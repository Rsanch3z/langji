import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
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

  const { userId } = await params;

  // 3. Parse body
  const body = await request.json().catch(() => null);
  if (!body || typeof body.suspended !== "boolean") {
    return NextResponse.json({ error: "Invalid body: suspended (boolean) required" }, { status: 400 });
  }

  const { suspended, reason } = body as { suspended: boolean; reason?: string };

  // 4. Upsert trapper_status
  const { error } = await db
    .from("trapper_status")
    .upsert({
      user_id: userId,
      suspended,
      suspended_reason: suspended ? (reason ?? null) : null,
    }, { onConflict: "user_id" });

  if (error) {
    console.error("org/trappers PATCH error:", error);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }

  // 5. Audit log
  await db.from("audit_logs").insert({
    actor_id: user.id,
    action: suspended ? "org_suspend_trapper" : "org_reinstate_trapper",
    target_type: "user",
    target_id: userId,
    before: null,
    after: { suspended, reason: reason ?? null },
  });

  return NextResponse.json({ ok: true });
}
