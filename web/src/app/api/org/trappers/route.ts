import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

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

  // 3. Get all users who have trap_tasks
  const { data: tasks } = await db
    .from("trap_tasks")
    .select("trapper_id");

  if (!tasks || tasks.length === 0) {
    return NextResponse.json({ trappers: [] }, { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } });
  }

  // Unique trapper IDs
  const trapperIds = [...new Set(tasks.map((t) => t.trapper_id).filter(Boolean))] as string[];

  if (trapperIds.length === 0) {
    return NextResponse.json({ trappers: [] });
  }

  // 4. Get profiles and trapper_status
  const [{ data: profiles }, { data: statuses }] = await Promise.all([
    db.from("profiles").select("id, nickname").in("id", trapperIds),
    db.from("trapper_status").select("user_id, suspended, suspended_reason, safety_ack_at").in("user_id", trapperIds),
  ]);

  // Task count per trapper
  const taskCountMap = new Map<string, number>();
  for (const t of tasks) {
    if (t.trapper_id) {
      taskCountMap.set(t.trapper_id, (taskCountMap.get(t.trapper_id) ?? 0) + 1);
    }
  }

  const statusMap = new Map<string, { suspended: boolean; suspended_reason: string | null; safety_ack_at: string | null }>();
  for (const s of statuses ?? []) {
    statusMap.set(s.user_id, {
      suspended: s.suspended ?? false,
      suspended_reason: s.suspended_reason ?? null,
      safety_ack_at: s.safety_ack_at ?? null,
    });
  }

  const result = (profiles ?? []).map((p) => {
    const st = statusMap.get(p.id);
    return {
      user_id: p.id,
      nickname: p.nickname,
      task_count: taskCountMap.get(p.id) ?? 0,
      suspended: st?.suspended ?? false,
      suspended_reason: st?.suspended_reason ?? null,
      safety_ack_at: st?.safety_ack_at ?? null,
    };
  });

  return NextResponse.json({ trappers: result }, { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } });
}
