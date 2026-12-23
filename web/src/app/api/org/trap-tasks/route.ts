import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const ACTIVE_STATUSES = ["planned", "set", "captured", "in_clinic", "post_op"];

export async function GET() {
  // 1. Auth
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 2. Role check
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. Query all active trap tasks
  const { data: tasks, error } = await db
    .from("trap_tasks")
    .select("id, animal_id, trapper_id, status, set_at, last_check_at, created_at")
    .in("status", ACTIVE_STATUSES)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("org/trap-tasks GET error:", error);
    return NextResponse.json({ error: "Query failed" }, { status: 500 });
  }

  if (!tasks || tasks.length === 0) {
    return NextResponse.json({ tasks: [] });
  }

  // 4. Get animal names and trapper nicknames
  const animalIds = [...new Set(tasks.map((t) => t.animal_id).filter(Boolean))] as string[];
  const trapperIds = [...new Set(tasks.map((t) => t.trapper_id).filter(Boolean))] as string[];

  const [{ data: animals }, { data: profiles }] = await Promise.all([
    animalIds.length > 0
      ? db.from("animals").select("id, name").in("id", animalIds)
      : Promise.resolve({ data: [] }),
    trapperIds.length > 0
      ? db.from("profiles").select("id, nickname").in("id", trapperIds)
      : Promise.resolve({ data: [] }),
  ]);

  const animalMap = new Map<string, string | null>();
  for (const a of animals ?? []) {
    animalMap.set(a.id, a.name);
  }

  const profileMap = new Map<string, string>();
  for (const p of profiles ?? []) {
    profileMap.set(p.id, p.nickname ?? p.id);
  }

  const now = Date.now();

  const result = tasks.map((t) => {
    // is_overdue: status is "set" and no last_check_at within 6 hours
    const isSet = t.status === "set";
    const lastCheck = t.last_check_at ? new Date(t.last_check_at).getTime() : (t.set_at ? new Date(t.set_at).getTime() : null);
    const isOverdue = isSet && lastCheck !== null && now - lastCheck > SIX_HOURS_MS;

    return {
      task_id: t.id,
      animal_id: t.animal_id,
      animal_name: t.animal_id ? (animalMap.get(t.animal_id) ?? null) : null,
      trapper_nickname: t.trapper_id ? (profileMap.get(t.trapper_id) ?? null) : null,
      status: t.status,
      set_at: t.set_at,
      last_check_at: t.last_check_at,
      is_overdue: isOverdue,
    };
  });

  return NextResponse.json({ tasks: result });
}
