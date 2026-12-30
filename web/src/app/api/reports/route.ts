import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const VALID_TARGET_TYPES = ["name", "photo", "user", "animal"] as const;

export async function POST(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const { target_type, target_id, reason } = body as {
    target_type: string;
    target_id: string;
    reason: string;
  };

  if (!target_type || !target_id || !reason) {
    return NextResponse.json({ error: "必填欄位不完整" }, { status: 400 });
  }
  if (!VALID_TARGET_TYPES.includes(target_type as typeof VALID_TARGET_TYPES[number])) {
    return NextResponse.json({ error: "無效的檢舉類型" }, { status: 400 });
  }
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(target_id)) {
    return NextResponse.json({ error: "無效的 target_id 格式" }, { status: 400 });
  }
  if (typeof reason !== "string" || reason.trim().length === 0 || reason.length > 500) {
    return NextResponse.json({ error: "檢舉原因須為 1–500 字" }, { status: 400 });
  }

  const db = createServiceSupabase();

  // 頻率限制：每日最多 10 次（SPEC §9）
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: reportCount } = await db
    .from("reports")
    .select("id", { count: "exact", head: true })
    .eq("reporter_id", user.id)
    .gte("created_at", since24h);
  if ((reportCount ?? 0) >= 10) {
    return NextResponse.json({ error: "每日檢舉上限 10 次，明天再試" }, { status: 429 });
  }

  const { error } = await db.from("reports").insert({
    reporter_id: user.id,
    target_type,
    target_id,
    reason: reason.trim(),
  });

  if (error) {
    console.error("reports insert error:", error.message);
    return NextResponse.json({ error: "儲存失敗，請稍後再試" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
