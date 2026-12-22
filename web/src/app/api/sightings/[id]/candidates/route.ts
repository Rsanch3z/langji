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
    .select("user_id, species")
    .eq("id", sightingId)
    .single();

  if (!sighting || sighting.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { data: candidates } = await db
    .from("match_candidates")
    .select("animal_id, rank, similarity, nearby")
    .eq("sighting_id", sightingId)
    .order("rank");

  return NextResponse.json({
    candidates: (candidates ?? []).map(c => ({
      ...c,
      species: sighting.species,
    })),
  });
}
