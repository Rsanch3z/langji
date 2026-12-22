import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const VALID_NEUTER_STATUS = ["confirmed_neutered", "confirmed_intact", "possibly_intact", "unknown"];
const VALID_EAR_NOTCH = ["left", "right", "none", "unclear"];
const VALID_STATUS = ["provisional", "active", "merged"];

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1. Verify user is authenticated
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 2. Check role
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;

  // 3. Parse body
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { name, neuter_status, ear_notch, status, marks } = body as {
    name?: string;
    neuter_status?: string;
    ear_notch?: string;
    status?: string;
    marks?: string;
  };

  // 4. Validate enum values
  if (neuter_status !== undefined && !VALID_NEUTER_STATUS.includes(neuter_status)) {
    return NextResponse.json({ error: "Invalid neuter_status" }, { status: 400 });
  }
  if (ear_notch !== undefined && !VALID_EAR_NOTCH.includes(ear_notch)) {
    return NextResponse.json({ error: "Invalid ear_notch" }, { status: 400 });
  }
  if (status !== undefined && !VALID_STATUS.includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  // 5. Fetch current animal for audit log
  const { data: before, error: fetchErr } = await db
    .from("animals")
    .select("name, neuter_status, ear_notch, status, marks")
    .eq("id", id)
    .single();

  if (fetchErr || !before) {
    return NextResponse.json({ error: "Animal not found" }, { status: 404 });
  }

  // 6. Build updates object
  const updates: Record<string, string | null> = {};
  if (name !== undefined) updates.name = name || null;
  if (neuter_status !== undefined) updates.neuter_status = neuter_status;
  if (ear_notch !== undefined) updates.ear_notch = ear_notch;
  if (status !== undefined) updates.status = status;
  if (marks !== undefined) updates.marks = marks || null;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  // 7. Update animals table
  const { error: updateErr } = await db
    .from("animals")
    .update(updates)
    .eq("id", id);

  if (updateErr) {
    console.error("org/animals PATCH error:", updateErr);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }

  // 8. Insert audit log
  const afterValues: Record<string, string | null> = {};
  for (const key of Object.keys(updates)) {
    afterValues[key] = updates[key];
  }

  await db.from("audit_logs").insert({
    actor_id: user.id,
    action: "org_edit_animal",
    target_type: "animal",
    target_id: id,
    before: before,
    after: afterValues,
  });

  return NextResponse.json({ ok: true });
}
