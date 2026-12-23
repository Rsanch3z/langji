import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

// Valid state transitions (trapper)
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
    .select("id, trapper_id, status")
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
    vet_outcome?: string;
  };

  const allowed = TRANSITIONS[task.status] ?? [];
  if (!allowed.includes(body.to_status)) {
    return NextResponse.json({ error: `Cannot transition from ${task.status} to ${body.to_status}` }, { status: 400 });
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

  await db.from("trap_tasks").update(updates).eq("id", id);

  await db.from("trap_events").insert({
    task_id: id,
    actor_id: user.id,
    from_status: task.status,
    to_status: body.to_status,
    photo_path: body.photo_path ?? null,
    lat: body.lat ?? null,
    lng: body.lng ?? null,
    note: body.note ?? null,
  });

  return NextResponse.json({ ok: true, status: body.to_status });
}
