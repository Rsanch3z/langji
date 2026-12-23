import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // Must have completed safety ack and not be suspended
  const { data: trapperRow } = await db
    .from("trapper_status")
    .select("safety_ack_at, suspended")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!trapperRow?.safety_ack_at) {
    return NextResponse.json({ error: "請先完成安全須知確認" }, { status: 403 });
  }
  if (trapperRow.suspended) {
    return NextResponse.json({ error: "帳號誘捕資格已暫停" }, { status: 403 });
  }

  const body = await request.json() as { animal_id?: string | null; cage_source?: string; note?: string | null };

  // Protected animals cannot be trapped
  if (body.animal_id) {
    const { data: animal } = await db
      .from("animals")
      .select("is_protected")
      .eq("id", body.animal_id)
      .maybeSingle();
    if (animal?.is_protected) {
      return NextResponse.json({ error: "受保護動物不可建立誘捕任務" }, { status: 403 });
    }
  }

  const { data: task, error } = await db
    .from("trap_tasks")
    .insert({
      trapper_id: user.id,
      animal_id: body.animal_id ?? null,
      status: "planned",
    })
    .select("id")
    .single();

  if (error || !task) {
    return NextResponse.json({ error: "建立失敗" }, { status: 500 });
  }

  return NextResponse.json({ id: task.id });
}
