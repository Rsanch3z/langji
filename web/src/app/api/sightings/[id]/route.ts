import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: sightingId } = await params;
  const db = createServiceSupabase();

  const { data: sighting } = await db
    .from("sightings")
    .select("user_id, species, crop_path, lat, lng")
    .eq("id", sightingId)
    .single();

  if (!sighting || sighting.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let cropUrl: string | null = null;
  if (sighting.crop_path) {
    const { data } = await db.storage.from("photos").createSignedUrl(sighting.crop_path, 3600);
    cropUrl = data?.signedUrl ?? null;
  }

  return NextResponse.json({
    species: sighting.species,
    crop_url: cropUrl,
    lat: sighting.lat,
    lng: sighting.lng,
  });
}
