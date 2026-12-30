import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

async function getOrgId(db: ReturnType<typeof createServiceSupabase>, userId: string) {
  const { data: profile } = await db
    .from("profiles")
    .select("role, org_id")
    .eq("id", userId)
    .single();
  if (!profile || !["org", "admin"].includes(profile.role)) return null;
  return profile.org_id as string | null;
}

export async function GET(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const orgId = await getOrgId(db, user.id);
  if (orgId === null && !(await isAdmin(db, user.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const VALID_TYPES = ["vet", "station"];

  let query = db
    .from("partners")
    .select("id, org_id, name, type, address, phone, opening_hours, active, created_at")
    .order("name");

  if (orgId) query = query.eq("org_id", orgId);
  if (type && VALID_TYPES.includes(type)) query = query.eq("type", type);

  const { data: partners, error } = await query;
  if (error) {
    console.error("partners db error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }
  return NextResponse.json({ partners: partners ?? [] }, { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } });
}

export async function POST(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const orgId = await getOrgId(db, user.id);
  if (!orgId) return NextResponse.json({ error: "Forbidden — no org_id" }, { status: 403 });

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const { name, type, address, phone, opening_hours } = body as {
    name?: string; type?: string; address?: string; phone?: string; opening_hours?: string;
  };

  if (!name || !type) return NextResponse.json({ error: "name and type required" }, { status: 400 });
  if (!["vet", "station"].includes(type)) return NextResponse.json({ error: "Invalid type" }, { status: 400 });

  const { data: partner, error } = await db
    .from("partners")
    .insert({ org_id: orgId, name, type, address: address ?? null, phone: phone ?? null, opening_hours: opening_hours ?? null })
    .select("id")
    .single();

  if (error) {
    console.error("partners db error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }
  return NextResponse.json({ id: partner.id });
}

async function isAdmin(db: ReturnType<typeof createServiceSupabase>, userId: string) {
  const { data } = await db.from("profiles").select("role").eq("id", userId).single();
  return data?.role === "admin";
}
