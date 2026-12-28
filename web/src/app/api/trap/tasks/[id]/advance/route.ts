import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const TRANSITIONS: Record<string, string[]> = {
  planned: ["set", "cancelled"],
  set: ["trapped", "cancelled"],
  trapped: ["at_vet", "cancelled"],
  at_vet: ["neutered", "already_neutered", "chip_found", "vet_declined"],
  neutered: ["released"],
  already_neutered: ["released"],
  chip_found: ["released"],
  vet_declined: ["released", "cancelled"],
};

// States that require chip_result to be set before transitioning away from at_vet
const AT_VET_OUTCOMES = ["neutered", "already_neutered", "chip_found", "vet_declined"];
// States that require verification to be set to pending (§5.8)
const PENDING_VERIFY_TARGETS = ["neutered", "already_neutered", "chip_found"];

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = createServiceSupabase();

  const { data: task } = await db
    .from("trap_tasks")
    .select("id, trapper_id, status, set_lat, set_lng")
    .eq("id", id)
    .maybeSingle();

  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  if (task.trapper_id !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json() as {
    to_status: string;
    lat?: number;
    lng?: number;
    note?: string;
    photo_path?: string;
    chip_result?: "none" | "found";
    vet_outcome?: "neutered" | "already_neutered" | "declined" | "chip_found";
    clinic_name?: string;
    receipt_path?: string;
    postop_path?: string;
    release_reason?: string;
  };

  // Whitelist vet_outcome to match DB CHECK constraint
  const VALID_VET_OUTCOMES = ["neutered", "already_neutered", "declined", "chip_found"];
  if (body.vet_outcome && !VALID_VET_OUTCOMES.includes(body.vet_outcome)) {
    return NextResponse.json({ error: "Invalid vet_outcome" }, { status: 400 });
  }

  const allowed = TRANSITIONS[task.status] ?? [];
  if (!allowed.includes(body.to_status)) {
    return NextResponse.json({ error: `Cannot transition from ${task.status} to ${body.to_status}` }, { status: 400 });
  }

  // §5.8 §3: 離開 at_vet 前必須確認晶片結果
  if (task.status === "at_vet" && AT_VET_OUTCOMES.includes(body.to_status)) {
    if (!body.chip_result) {
      return NextResponse.json({ error: "請先選擇晶片掃描結果再繼續" }, { status: 400 });
    }
  }

  // §5.8 §4: 上傳絕育結果需要收據與術後照片
  if (body.to_status === "neutered") {
    if (!body.receipt_path) {
      return NextResponse.json({ error: "請上傳醫院收據照片" }, { status: 400 });
    }
    if (!body.postop_path) {
      return NextResponse.json({ error: "請上傳術後照片" }, { status: 400 });
    }
  }

  // §5.8 §5: 放回距離限制 200 公尺
  if (body.to_status === "released" && body.lat && body.lng && task.set_lat && task.set_lng) {
    const dist = haversineMeters(task.set_lat, task.set_lng, body.lat, body.lng);
    if (dist > 200 && !body.release_reason) {
      return NextResponse.json({
        error: "放回地點距誘捕地點超過 200 公尺，請說明原因",
        distance_m: Math.round(dist),
        requires_reason: true,
      }, { status: 422 });
    }
  }

  // Build update payload
  const updates: Record<string, unknown> = { status: body.to_status };

  if (body.to_status === "set" && body.lat && body.lng) {
    updates.set_lat = body.lat;
    updates.set_lng = body.lng;
    updates.set_at = new Date().toISOString();
  }
  if (body.to_status === "released" && body.lat && body.lng) {
    updates.release_lat = body.lat;
    updates.release_lng = body.lng;
    updates.released_at = new Date().toISOString();
  }
  if (body.chip_result) updates.chip_result = body.chip_result;
  if (body.vet_outcome) updates.vet_outcome = body.vet_outcome;
  if (body.receipt_path) updates.receipt_path = body.receipt_path;
  if (body.postop_path) updates.postop_path = body.postop_path;
  if (body.clinic_name) updates.vet_note = body.clinic_name;

  // §5.8: 自行回報的絕育結果先設為待驗證
  if (PENDING_VERIFY_TARGETS.includes(body.to_status)) {
    updates.verification = "pending";
    // Map to_status → vet_outcome if not explicitly provided
    if (!body.vet_outcome) {
      if (body.to_status === "neutered") updates.vet_outcome = "neutered";
      else if (body.to_status === "already_neutered") updates.vet_outcome = "already_neutered";
      else if (body.to_status === "chip_found") updates.vet_outcome = "chip_found";
    }
  }

  await db.from("trap_tasks").update(updates).eq("id", id);

  await db.from("trap_events").insert({
    task_id: id,
    actor_id: user.id,
    from_status: task.status,
    to_status: body.to_status,
    photo_path: body.photo_path ?? body.postop_path ?? null,
    lat: body.lat ?? null,
    lng: body.lng ?? null,
    note: body.note ?? (body.release_reason ? `放回原因：${body.release_reason}` : null),
  });

  return NextResponse.json({ ok: true, status: body.to_status });
}
