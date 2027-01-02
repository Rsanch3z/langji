import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

const ACTIVE_STATUSES = ["planned", "set", "trapped", "at_vet", "neutered", "already_neutered", "chip_found", "vet_declined"];

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  const [{ data: trapperRow }, { data: tasks }] = await Promise.all([
    db.from("trapper_status").select("safety_ack_at, suspended").eq("user_id", user.id).maybeSingle(),
    db.from("trap_tasks")
      .select("id, animal_id, status, created_at")
      .eq("trapper_id", user.id)
      .in("status", ACTIVE_STATUSES)
      .order("created_at", { ascending: false }),
  ]);

  const registered = !!trapperRow?.safety_ack_at && !trapperRow?.suspended;

  return NextResponse.json({
    registered,
    safety_ack_at: trapperRow?.safety_ack_at ?? null,
    active_tasks: tasks ?? [],
  }, {
    headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" },
  });
}
