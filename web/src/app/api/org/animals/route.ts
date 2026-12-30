import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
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

  // 3. Parse query params for filtering
  const { searchParams } = new URL(request.url);
  const speciesFilter = searchParams.get("species");
  const earNotchFilter = searchParams.get("ear_notch");
  const neuterStatusFilter = searchParams.get("neuter_status");

  const VALID_SPECIES = ["cat", "dog"];
  const VALID_EAR_NOTCH = ["left", "right", "none", "unclear"];
  const VALID_NEUTER_STATUS = ["confirmed_neutered", "confirmed_intact", "possibly_intact", "unknown"];

  // 4. Build query
  let query = db
    .from("animals")
    .select("id, species, name, status, coat_color, ear_notch, neuter_status, sex, is_protected, created_at")
    .in("status", ["active", "provisional"])
    .order("created_at", { ascending: false })
    .limit(500);

  if (speciesFilter && VALID_SPECIES.includes(speciesFilter)) {
    query = query.eq("species", speciesFilter);
  }
  if (earNotchFilter && VALID_EAR_NOTCH.includes(earNotchFilter)) {
    query = query.eq("ear_notch", earNotchFilter);
  }
  if (neuterStatusFilter && VALID_NEUTER_STATUS.includes(neuterStatusFilter)) {
    query = query.eq("neuter_status", neuterStatusFilter);
  }

  const { data: animals, error: animalsErr } = await query;

  if (animalsErr) {
    console.error("org/animals query error:", animalsErr);
    return NextResponse.json({ error: "Query failed" }, { status: 500 });
  }

  if (!animals || animals.length === 0) {
    return NextResponse.json({ animals: [] }, { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } });
  }

  // 5. For each animal, get latest confirmed sighting lat/lng and sighting count
  const animalIds = animals.map((a) => a.id);

  // Get sighting counts
  const { data: sightingCounts } = await db
    .from("sightings")
    .select("animal_id")
    .in("animal_id", animalIds)
    .eq("status", "confirmed");

  const countMap = new Map<string, number>();
  for (const s of sightingCounts ?? []) {
    countMap.set(s.animal_id, (countMap.get(s.animal_id) ?? 0) + 1);
  }

  // Get latest sighting per animal (exact lat/lng, NOT snapped)
  const { data: latestSightings } = await db
    .from("sightings")
    .select("animal_id, lat, lng, taken_at")
    .in("animal_id", animalIds)
    .eq("status", "confirmed")
    .order("taken_at", { ascending: false });

  const latestMap = new Map<string, { lat: number; lng: number; taken_at: string }>();
  for (const s of latestSightings ?? []) {
    if (!latestMap.has(s.animal_id)) {
      latestMap.set(s.animal_id, { lat: s.lat, lng: s.lng, taken_at: s.taken_at });
    }
  }

  const result = animals.map((a) => {
    const latest = latestMap.get(a.id);
    return {
      id: a.id,
      species: a.species,
      name: a.name,
      status: a.status,
      coat_color: a.coat_color,
      ear_notch: a.ear_notch,
      neuter_status: a.neuter_status,
      sex: a.sex,
      is_protected: a.is_protected ?? false,
      lat: latest?.lat ?? null,
      lng: latest?.lng ?? null,
      sighting_count: countMap.get(a.id) ?? 0,
      latest_sighting_at: latest?.taken_at ?? null,
    };
  });

  return NextResponse.json({ animals: result }, { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } });
}

export async function POST(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const { species, name, ear_notch, sex, coat_color, neuter_status, microchip, marks } = body;

  const VALID_SPECIES = ["cat", "dog"];
  const VALID_EAR_NOTCH = ["left", "right", "none", "unclear"];
  const VALID_NEUTER_STATUS = ["confirmed_neutered", "confirmed_intact", "possibly_intact", "unknown"];
  const VALID_SEX = ["male", "female", "unknown"];

  if (!species || !VALID_SPECIES.includes(species)) {
    return NextResponse.json({ error: "Invalid species" }, { status: 400 });
  }
  if (!ear_notch || !VALID_EAR_NOTCH.includes(ear_notch)) {
    return NextResponse.json({ error: "Invalid ear_notch" }, { status: 400 });
  }
  if (!neuter_status || !VALID_NEUTER_STATUS.includes(neuter_status)) {
    return NextResponse.json({ error: "Invalid neuter_status" }, { status: 400 });
  }

  const { data: animal, error } = await db.from("animals").insert({
    species,
    name: name?.trim() || null,
    ear_notch,
    sex: VALID_SEX.includes(sex) ? sex : "unknown",
    coat_color: coat_color?.trim() || "unknown",
    neuter_status,
    microchip: microchip?.trim() || null,
    marks: marks?.trim() || null,
    status: "active",
    created_by: user.id,
  }).select("id").single();

  if (error) {
    console.error("org animal create error:", error);
    return NextResponse.json({ error: "Failed to create" }, { status: 500 });
  }

  return NextResponse.json({ id: animal.id }, { status: 201 });
}
