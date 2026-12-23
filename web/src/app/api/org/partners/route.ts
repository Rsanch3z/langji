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

  // 3. Query partners table (MVP: read-only)
  const { data: partners, error } = await db
    .from("partners")
    .select("id, name, address, phone, status, type")
    .order("name", { ascending: true });

  if (error) {
    // Table may not exist yet — return empty
    console.warn("org/partners GET:", error.message);
    return NextResponse.json({ partners: [] });
  }

  return NextResponse.json({ partners: partners ?? [] });
}
