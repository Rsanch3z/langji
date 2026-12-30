import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "請先登入再申請" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const { org_name, org_type, contact_name, contact_email, phone, address, purpose } = body;

  const VALID_TYPES = ["gov_dept", "ngo", "vet_hospital", "shelter", "station"];
  if (!org_name || !org_type || !contact_name || !contact_email) {
    return NextResponse.json({ error: "必填欄位不完整" }, { status: 400 });
  }
  if (!VALID_TYPES.includes(org_type)) {
    return NextResponse.json({ error: "無效的機構類型" }, { status: 400 });
  }
  if (contact_email.length > 254 || org_name.length > 100) {
    return NextResponse.json({ error: "欄位內容過長" }, { status: 400 });
  }

  const db = createServiceSupabase();

  // 頻率限制：7 天內最多 3 次（SPEC §9）
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { count: recentCount } = await db
    .from("org_applications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", since7d);
  if ((recentCount ?? 0) >= 3) {
    return NextResponse.json({ error: "申請次數過多，請 7 天後再試" }, { status: 429 });
  }

  // Check for existing pending/approved application
  const { data: existing } = await db
    .from("org_applications")
    .select("id, status")
    .eq("user_id", user.id)
    .in("status", ["pending", "approved"])
    .maybeSingle();

  if (existing) {
    const msg = existing.status === "approved" ? "您的帳號已是機構帳號" : "已有待審核的申請，請等候通知";
    return NextResponse.json({ error: msg }, { status: 409 });
  }

  const { error } = await db.from("org_applications").insert({
    user_id: user.id,
    org_name,
    org_type,
    contact_name,
    contact_email,
    phone: phone || null,
    address: address || null,
    purpose: purpose || null,
  });

  if (error) {
    console.error("org_apply insert error:", error);
    return NextResponse.json({ error: "儲存失敗，請稍後再試" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
