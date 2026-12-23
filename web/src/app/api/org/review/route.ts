import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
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

  // 3. Query escalated vote_cases with related data
  const { data: cases, error } = await db
    .from("vote_cases")
    .select(`
      id,
      sighting_id,
      animal_id,
      expires_at,
      created_at,
      sightings!inner (
        crop_path,
        user_id,
        similarity
      ),
      animals (
        name,
        species
      )
    `)
    .eq("status", "escalated")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("org/review GET error:", error);
    return NextResponse.json({ error: "Query failed" }, { status: 500 });
  }

  if (!cases || cases.length === 0) {
    return NextResponse.json({ cases: [] });
  }

  // 4. Get vote counts for each case
  const caseIds = cases.map((c) => c.id);
  const { data: votes } = await db
    .from("votes")
    .select("case_id, agree")
    .in("case_id", caseIds);

  const voteMap = new Map<string, { agree: number; disagree: number }>();
  for (const v of votes ?? []) {
    const cur = voteMap.get(v.case_id) ?? { agree: 0, disagree: 0 };
    if (v.agree === true) cur.agree++;
    if (v.agree === false) cur.disagree++;
    voteMap.set(v.case_id, cur);
  }

  // 5. Get signed URLs for photos
  const result = await Promise.all(
    cases.map(async (c) => {
      const sighting = Array.isArray(c.sightings) ? c.sightings[0] : c.sightings;
      const animal = Array.isArray(c.animals) ? c.animals[0] : c.animals;
      const cropPath = sighting?.crop_path ?? null;
      let signedPhotoUrl: string | null = null;

      if (cropPath) {
        const { data: signed } = await db.storage
          .from("photos")
          .createSignedUrl(cropPath, 3600);
        signedPhotoUrl = signed?.signedUrl ?? null;
      }

      const counts = voteMap.get(c.id) ?? { agree: 0, disagree: 0 };

      return {
        case_id: c.id,
        sighting_id: c.sighting_id,
        animal_id: c.animal_id,
        animal_name: animal?.name ?? null,
        animal_species: animal?.species ?? null,
        agree_count: counts.agree,
        disagree_count: counts.disagree,
        new_photo_url: signedPhotoUrl,
        similarity: sighting?.similarity ?? null,
        expires_at: c.expires_at,
        created_at: c.created_at,
      };
    })
  );

  return NextResponse.json({ cases: result });
}
