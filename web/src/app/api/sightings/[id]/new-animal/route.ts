import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: sightingId } = await params;
  const body = await request.json();
  const { species, coat_color, coat_pattern, body_size, ear_shape, tail, sex, ear_notch, marks, collar, conditions, companions } = body;

  if (!species || !coat_color || !ear_notch) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const db = createServiceSupabase();

  const { data: sighting } = await db
    .from("sightings")
    .select("user_id, status, lat, lng")
    .eq("id", sightingId)
    .single();

  if (!sighting || sighting.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (sighting.status !== "draft") {
    return NextResponse.json({ error: "Already processed" }, { status: 409 });
  }

  // 建立新 provisional 動物
  const { data: animal, error: animalErr } = await db
    .from("animals")
    .insert({
      species,
      coat_color,
      coat_pattern: coat_pattern || null,
      body_size: body_size || null,
      ear_shape: ear_shape || "unknown",
      tail: tail || "unknown",
      sex: sex || "unknown",
      ear_notch,
      marks: marks || null,
      status: "provisional",
      created_by: user.id,
    })
    .select("id")
    .single();

  if (animalErr) return NextResponse.json({ error: animalErr.message }, { status: 500 });

  // 第一筆目擊直接 confirmed，讓下次可以比對到；同時存觀察欄位
  await db.from("sightings").update({
    status: "confirmed",
    animal_id: animal.id,
    collar: collar || "unknown",
    conditions: Array.isArray(conditions) ? conditions : [],
    companions: typeof companions === "number" ? companions : null,
  }).eq("id", sightingId);

  // 建立收藏
  await db.from("collections").insert({
    user_id: user.id,
    animal_id: animal.id,
    first_sighting_id: sightingId,
  });

  // 給點數
  await db.from("points_ledger").insert({
    user_id: user.id,
    sighting_id: sightingId,
    reason: "new_animal",
    points: 10,
  });

  return NextResponse.json({ animal_id: animal.id });
}
