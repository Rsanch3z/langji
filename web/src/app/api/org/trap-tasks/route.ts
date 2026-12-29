import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const ACTIVE_STATUSES = ["planned", "set", "trapped", "at_vet", "neutered", "already_neutered", "chip_found", "vet_declined"];
const PENDING_VERIFY_STATUSES = ["released"];

async function checkOrgRole(user: { id: string }, db: ReturnType<typeof createServiceSupabase>) {
  const { data: profile } = await db.from("profiles").select("role, org_id").eq("id", user.id).single();
  if (!profile || !["org", "admin"].includes(profile.role)) return null;
  return profile as { role: string; org_id: string | null };
}

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const profile = await checkOrgRole(user, db);
  if (!profile) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // S2: 依機構隔離任務資料，admin 可看全部
  let activeQuery = db.from("trap_tasks")
    .select("id, animal_id, trapper_id, status, verification, vet_outcome, set_at, last_check_at, created_at")
    .in("status", ACTIVE_STATUSES)
    .order("created_at", { ascending: false });
  let pendingQuery = db.from("trap_tasks")
    .select("id, animal_id, trapper_id, status, verification, vet_outcome, set_at, last_check_at, created_at")
    .in("status", PENDING_VERIFY_STATUSES)
    .eq("verification", "pending")
    .not("vet_outcome", "is", null)
    .order("created_at", { ascending: false });

  if (profile.role === "org" && profile.org_id) {
    activeQuery = activeQuery.eq("org_id", profile.org_id);
    pendingQuery = pendingQuery.eq("org_id", profile.org_id);
  }

  const [{ data: activeTasks }, { data: pendingTasks }] = await Promise.all([
    activeQuery,
    pendingQuery,
  ]);

  const tasks = [...(activeTasks ?? []), ...(pendingTasks ?? [])];
  if (tasks.length === 0) return NextResponse.json({ tasks: [] });

  const animalIds = [...new Set(tasks.map(t => t.animal_id).filter(Boolean))] as string[];
  const trapperIds = [...new Set(tasks.map(t => t.trapper_id).filter(Boolean))] as string[];

  const [{ data: animals }, { data: profiles }] = await Promise.all([
    animalIds.length > 0 ? db.from("animals").select("id, name").in("id", animalIds) : { data: [] },
    trapperIds.length > 0 ? db.from("profiles").select("id, nickname").in("id", trapperIds) : { data: [] },
  ]);

  const animalMap = new Map((animals ?? []).map(a => [a.id, a.name]));
  const profileMap = new Map((profiles ?? []).map(p => [p.id, p.nickname ?? p.id]));
  const now = Date.now();

  const result = tasks.map(t => {
    const lastCheck = t.last_check_at ? new Date(t.last_check_at).getTime() : (t.set_at ? new Date(t.set_at).getTime() : null);
    const isOverdue = t.status === "set" && lastCheck !== null && now - lastCheck > SIX_HOURS_MS;
    return {
      task_id: t.id,
      animal_id: t.animal_id,
      animal_name: t.animal_id ? (animalMap.get(t.animal_id) ?? null) : null,
      trapper_nickname: t.trapper_id ? (profileMap.get(t.trapper_id) ?? null) : null,
      status: t.status,
      verification: t.verification,
      vet_outcome: t.vet_outcome,
      set_at: t.set_at,
      last_check_at: t.last_check_at,
      is_overdue: isOverdue,
    };
  });

  return NextResponse.json({ tasks: result });
}

export async function PATCH(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const profile = await checkOrgRole(user, db);
  if (!profile) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json() as { task_id: string; action: "verify" | "reject" };
  if (!body.task_id || !["verify", "reject"].includes(body.action)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: task } = await db
    .from("trap_tasks")
    .select("id, animal_id, trapper_id, vet_outcome, verification, status, chip_result, chip_number, postop_path, set_lat, set_lng, org_id")
    .eq("id", body.task_id)
    .maybeSingle();

  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  // S2: 確認任務屬於同一機構
  if (profile.role === "org" && profile.org_id && task.org_id !== profile.org_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (task.verification !== "pending") return NextResponse.json({ error: "Already verified" }, { status: 409 });

  const newVerification = body.action === "verify" ? "verified" : "rejected";
  await db.from("trap_tasks").update({ verification: newVerification }).eq("id", body.task_id);

  // 驗證通過 → 完整更新動物檔案（SPEC §5.8 驗證段落）
  if (body.action === "verify" && task.animal_id) {
    const animalUpdates: Record<string, unknown> = {};

    if (["neutered", "already_neutered"].includes(task.vet_outcome ?? "")) {
      animalUpdates.neuter_status = "confirmed_neutered";
      animalUpdates.sex_verified = true;
    }
    if (task.chip_result === "found" && task.chip_number) {
      animalUpdates.microchip = task.chip_number;
    }

    if (Object.keys(animalUpdates).length > 0) {
      await db.from("animals").update(animalUpdates).eq("id", task.animal_id);
    }

    // 術後照片新增 clinical 目擊（SPEC §5.8）
    if (task.postop_path && task.animal_id) {
      // P2+P3: 取得動物種類，補齊 NOT NULL 欄位
      const { data: animal } = await db.from("animals").select("species").eq("id", task.animal_id).maybeSingle();
      await db.from("sightings").insert({
        animal_id: task.animal_id,
        user_id: task.trapper_id,
        species: (animal?.species ?? "cat") as "cat" | "dog",
        status: "confirmed",
        kind: "clinical",
        photo_path: task.postop_path,
        crop_path: task.postop_path,
        lat: task.set_lat ?? 0,
        lng: task.set_lng ?? 0,
        location_source: "gps",
        taken_at: new Date().toISOString(),
        is_demo: false,
      });
    }
  }

  return NextResponse.json({ ok: true, verification: newVerification });
}
