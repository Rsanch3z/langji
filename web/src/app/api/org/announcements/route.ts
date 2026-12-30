import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const VALID_KINDS = ["education", "emergency", "tnr_event", "adoption", "notice"] as const;
type AnnouncementKind = typeof VALID_KINDS[number];

export async function GET(_request: NextRequest) {
  // 1. Auth
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 2. Role check + get org_id
  const { data: profile } = await db
    .from("profiles")
    .select("role, org_id")
    .eq("id", user.id)
    .single();

  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. Query announcements for this org
  let query = db
    .from("org_announcements")
    .select("id, org_id, author_id, kind, title, body, area, starts_at, ends_at, is_published, created_at, updated_at")
    .order("created_at", { ascending: false });

  // Admin sees all; org role scoped to their org
  if (profile.role === "org" && profile.org_id) {
    query = query.eq("org_id", profile.org_id);
  }

  const { data: announcements, error } = await query;

  if (error) {
    console.error("org/announcements GET error:", error);
    return NextResponse.json({ error: "Query failed" }, { status: 500 });
  }

  return NextResponse.json({ announcements: announcements ?? [] }, { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } });
}

export async function POST(request: NextRequest) {
  // 1. Auth
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 2. Role check + get org_id
  const { data: profile } = await db
    .from("profiles")
    .select("role, org_id")
    .eq("id", user.id)
    .single();

  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. Parse body
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { kind, title, body: announcementBody, area, starts_at, ends_at, is_published } = body as {
    kind?: string;
    title?: string;
    body?: string;
    area?: string;
    starts_at?: string;
    ends_at?: string;
    is_published?: boolean;
  };

  // 4. Validate required fields
  if (!kind || !VALID_KINDS.includes(kind as AnnouncementKind)) {
    return NextResponse.json({ error: "Invalid or missing kind" }, { status: 400 });
  }
  if (!title || typeof title !== "string" || title.trim() === "") {
    return NextResponse.json({ error: "Missing title" }, { status: 400 });
  }
  if (!announcementBody || typeof announcementBody !== "string" || announcementBody.trim() === "") {
    return NextResponse.json({ error: "Missing body" }, { status: 400 });
  }

  // 5. Insert
  const { data: created, error: insertErr } = await db
    .from("org_announcements")
    .insert({
      org_id: profile.org_id ?? null,
      author_id: user.id,
      kind,
      title: title.trim(),
      body: announcementBody.trim(),
      area: area?.trim() || null,
      starts_at: starts_at || null,
      ends_at: ends_at || null,
      is_published: is_published ?? false,
    })
    .select("id")
    .single();

  if (insertErr) {
    console.error("org/announcements POST error:", insertErr);
    return NextResponse.json({ error: "Insert failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
}
