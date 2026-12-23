import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: sightingId } = await params;
  const db = createServiceSupabase();

  const { data: sighting } = await db
    .from("sightings")
    .select("user_id, species, crop_path")
    .eq("id", sightingId)
    .single();

  if (!sighting || sighting.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Signed URL for the user's own sighting photo
  let mySightingPhotoUrl: string | null = null;
  if (sighting.crop_path) {
    const { data } = await db.storage.from("photos").createSignedUrl(sighting.crop_path, 3600);
    mySightingPhotoUrl = data?.signedUrl ?? null;
  }

  const { data: candidates } = await db
    .from("match_candidates")
    .select("animal_id, rank, similarity, nearby")
    .eq("sighting_id", sightingId)
    .order("rank");

  if (!candidates?.length) {
    return NextResponse.json({ candidates: [], my_photo_url: mySightingPhotoUrl });
  }

  // Enrich each candidate with animal info + latest confirmed sighting photo
  const enriched = await Promise.all(candidates.map(async (c) => {
    const { data: animal } = await db
      .from("animals")
      .select("name, coat_color, coat_pattern, species")
      .eq("id", c.animal_id)
      .single();

    const { data: latestSighting } = await db
      .from("sightings")
      .select("crop_path")
      .eq("animal_id", c.animal_id)
      .in("status", ["confirmed", "pending"])
      .order("taken_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let photoUrl: string | null = null;
    if (latestSighting?.crop_path) {
      const { data } = await db.storage.from("photos").createSignedUrl(latestSighting.crop_path, 3600);
      photoUrl = data?.signedUrl ?? null;
    }

    return {
      animal_id: c.animal_id,
      rank: c.rank,
      similarity: c.similarity,
      nearby: c.nearby,
      species: animal?.species ?? sighting.species,
      name: animal?.name ?? null,
      coat_color: animal?.coat_color ?? null,
      coat_pattern: animal?.coat_pattern ?? null,
      photo_url: photoUrl,
    };
  }));

  return NextResponse.json({
    candidates: enriched,
    my_photo_url: mySightingPhotoUrl,
  });
}
