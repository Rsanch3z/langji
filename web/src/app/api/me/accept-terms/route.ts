import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

// Cookie 效期：365 天
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

export async function POST() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const { error } = await db
    .from("profiles")
    .update({ accepted_terms_at: new Date().toISOString() })
    .eq("id", user.id);

  if (error) {
    console.error("accept-terms db error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set("terms_v1", "1", {
    path: "/",
    maxAge: COOKIE_MAX_AGE,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
