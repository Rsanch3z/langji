import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const VALID_NEUTER_STATUS = ["confirmed_neutered", "confirmed_intact", "possibly_intact", "unknown"];
const VALID_EAR_NOTCH = ["left", "right", "none", "unclear"];
const VALID_STATUS = ["provisional", "active", "merged"];

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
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

  const { id } = await params;

  // 3. Fetch animal
  const { data: animal, error: animalErr } = await db
    .from("animals")
    .select("id, species, name, status, ear_notch, sex, coat_color, coat_pattern, body_size, marks, neuter_status, is_protected, microchip, created_at")
    .eq("id", id)
    .single();

  if (animalErr || !animal) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // 4. Fetch confirmed sightings
  const { data: sightingsRaw } = await db
    .from("sightings")
    .select("id, taken_at, lat, lng, crop_path, similarity")
    .eq("animal_id", id)
    .eq("status", "confirmed")
    .order("taken_at", { ascending: false });

  const sightingsList = sightingsRaw ?? [];

  // 5. Generate signed URLs
  const sightings = await Promise.all(
    sightingsList.map(async (s) => {
      let cropUrl: string | null = null;
      if (s.crop_path) {
        const { data } = await db.storage
          .from("photos")
          .createSignedUrl(s.crop_path, 3600);
        cropUrl = data?.signedUrl ?? null;
      }
      return {
        id: s.id,
        taken_at: s.taken_at,
        lat: s.lat,
        lng: s.lng,
        crop_url: cropUrl,
        similarity: s.similarity,
      };
    })
  );

  // 6. Main photo
  let mainPhotoUrl: string | null = null;
  if (sightings.length > 0) {
    const oldest = sightings[sightings.length - 1];
    mainPhotoUrl = oldest.crop_url ?? sightings[0].crop_url ?? null;
  }

  return NextResponse.json({ animal, main_photo_url: mainPhotoUrl, sightings });
}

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

  const { name, neuter_status, ear_notch, status, marks, microchip, is_protected, sex, protection_reason } = body as {
    name?: string;
    neuter_status?: string;
    ear_notch?: string;
    status?: string;
    marks?: string;
    microchip?: string;
    is_protected?: boolean;
    sex?: string;
    protection_reason?: string;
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

  const VALID_SEX = ["male", "female", "unknown"];
  if (sex !== undefined && !VALID_SEX.includes(sex)) {
    return NextResponse.json({ error: "Invalid sex" }, { status: 400 });
  }

  // 5. Fetch current animal for audit log
  const { data: before, error: fetchErr } = await db
    .from("animals")
    .select("name, neuter_status, ear_notch, status, marks, microchip, is_protected, sex, protection_reason")
    .eq("id", id)
    .single();

  if (fetchErr || !before) {
    return NextResponse.json({ error: "Animal not found" }, { status: 404 });
  }

  // 6. Build updates object
  const updates: Record<string, string | boolean | null> = {};
  if (name !== undefined) updates.name = name || null;
  if (neuter_status !== undefined) updates.neuter_status = neuter_status;
  if (ear_notch !== undefined) updates.ear_notch = ear_notch;
  if (status !== undefined) updates.status = status;
  if (marks !== undefined) updates.marks = marks || null;
  if (microchip !== undefined) updates.microchip = microchip || null;
  if (is_protected !== undefined) updates.is_protected = is_protected;
  if (protection_reason !== undefined) updates.protection_reason = protection_reason || null;
  // When clearing protection, also clear the reason
  if (is_protected === false) updates.protection_reason = null;
  if (sex !== undefined) {
    updates.sex = sex;
    // If neuter_status is also being set, mark sex_verified
    if (neuter_status !== undefined) updates.sex_verified = true;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  // 7. Update animals table
  const { error: updateErr } = await db
    .from("animals")
    .update(updates as Record<string, unknown>)
    .eq("id", id);

  if (updateErr) {
    console.error("org/animals PATCH error:", updateErr);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }

  // 8. Insert audit log
  const afterValues: Record<string, unknown> = {};
  for (const key of Object.keys(updates)) {
    afterValues[key] = updates[key];
  }

  const action =
    is_protected !== undefined && is_protected !== before.is_protected
      ? is_protected
        ? "org_set_protected"
        : "org_unset_protected"
      : "org_edit_animal";

  await db.from("audit_logs").insert({
    actor_id: user.id,
    action,
    target_type: "animal",
    target_id: id,
    before: before,
    after: {
      ...afterValues,
      ...(is_protected !== undefined && protection_reason !== undefined
        ? { protection_reason }
        : {}),
    },
  });

  return NextResponse.json({ ok: true });
}
