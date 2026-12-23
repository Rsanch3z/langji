import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const VALID_KINDS = ["education", "emergency", "tnr_event", "adoption", "notice"] as const;
type AnnouncementKind = typeof VALID_KINDS[number];

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id } = await params;

  // 3. Verify announcement exists and belongs to this org
  const { data: existing, error: fetchErr } = await db
    .from("org_announcements")
    .select("id, org_id")
    .eq("id", id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (profile.role === "org" && existing.org_id !== profile.org_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 4. Parse body
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { kind, title, body: announcementBody, area, starts_at, ends_at, is_published } = body as {
    kind?: string;
    title?: string;
    body?: string;
    area?: string;
    starts_at?: string | null;
    ends_at?: string | null;
    is_published?: boolean;
  };

  // 5. Validate
  if (kind !== undefined && !VALID_KINDS.includes(kind as AnnouncementKind)) {
    return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
  }

  // 6. Build updates
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (kind !== undefined) updates.kind = kind;
  if (title !== undefined) updates.title = title.trim();
  if (announcementBody !== undefined) updates.body = announcementBody.trim();
  if (area !== undefined) updates.area = area?.trim() || null;
  if (starts_at !== undefined) updates.starts_at = starts_at || null;
  if (ends_at !== undefined) updates.ends_at = ends_at || null;
  if (is_published !== undefined) updates.is_published = is_published;

  const { error: updateErr } = await db
    .from("org_announcements")
    .update(updates)
    .eq("id", id);

  if (updateErr) {
    console.error("org/announcements PATCH error:", updateErr);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id } = await params;

  // 3. Verify announcement exists and belongs to this org
  const { data: existing, error: fetchErr } = await db
    .from("org_announcements")
    .select("id, org_id")
    .eq("id", id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (profile.role === "org" && existing.org_id !== profile.org_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 4. Delete
  const { error: deleteErr } = await db
    .from("org_announcements")
    .delete()
    .eq("id", id);

  if (deleteErr) {
    console.error("org/announcements DELETE error:", deleteErr);
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
