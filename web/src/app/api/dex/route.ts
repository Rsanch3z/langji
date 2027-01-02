import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const NEARBY_DEG = 0.14; // ~15 km bounding box
const SHOW_DEMO = process.env.SHOW_DEMO === "true";

export async function GET(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const lat = parseFloat(searchParams.get("lat") ?? "");
  const lng = parseFloat(searchParams.get("lng") ?? "");
  const hasLocation = !isNaN(lat) && !isNaN(lng);

  const db = createServiceSupabase();

  // 1. User's collected animals
  const { data: cols } = await db
    .from("collections")
    .select(`
      animal_id,
      unlocked_at,
      animals (id, species, name, status, ear_notch, sex, coat_color, is_protected, is_demo),
      sightings!first_sighting_id (crop_path)
    `)
    .eq("user_id", user.id);

  const filteredCols = SHOW_DEMO
    ? (cols ?? [])
    : (cols ?? []).filter(c => !(c.animals as unknown as { is_demo?: boolean } | null)?.is_demo);
  const collectedIds = new Set(filteredCols.map(c => c.animal_id));

  // 2. Nearby uncollected animals (only if location provided)
  let nearbyAnimalIds = new Set<string>();
  if (hasLocation) {
    let nearbyQ = db
      .from("sightings")
      .select("animal_id")
      .eq("status", "confirmed")
      .eq("kind", "field")
      .gte("lat", lat - NEARBY_DEG)
      .lte("lat", lat + NEARBY_DEG)
      .gte("lng", lng - NEARBY_DEG)
      .lte("lng", lng + NEARBY_DEG)
      .not("animal_id", "is", null);
    if (!SHOW_DEMO) nearbyQ = nearbyQ.eq("is_demo", false);
    const { data: nearbySightings } = await nearbyQ;

    // Fetch those animals' status
    const candidateIds = [...new Set((nearbySightings ?? []).map(s => s.animal_id as string))];
    if (candidateIds.length > 0) {
      let nearbyAnimalsQ = db
        .from("animals")
        .select("id")
        .in("id", candidateIds)
        .eq("status", "active");
      if (!SHOW_DEMO) nearbyAnimalsQ = nearbyAnimalsQ.eq("is_demo", false);
      const { data: nearbyAnimals } = await nearbyAnimalsQ;
      nearbyAnimalIds = new Set((nearbyAnimals ?? []).map(a => a.id));
    }
  }

  // 3. Build signed URLs for collected animals in one pass
  const cropPaths = (cols ?? [])
    .map(c => (c.sightings as unknown as { crop_path: string } | null)?.crop_path)
    .filter(Boolean) as string[];

  const signedUrlMap = new Map<string, string>();
  if (cropPaths.length > 0) {
    const { data: urls } = await db.storage.from("photos").createSignedUrls(cropPaths, 3600);
    for (const u of urls ?? []) {
      if (u.signedUrl && u.path) signedUrlMap.set(u.path, u.signedUrl);
    }
  }

  // 4. Build collected items
  const items: {
    animal_id: string;
    species: string;
    collected: boolean;
    name?: string | null;
    coat_color?: string;
    photo_url?: string | null;
    ear_notch?: string;
    sex?: string;
    unlocked_at?: string;
  }[] = [];

  for (const c of filteredCols) {
    const a = c.animals as unknown as { id: string; species: string; name: string | null; status: string; ear_notch: string; sex: string; coat_color: string; is_protected: boolean; is_demo?: boolean };
    const sighting = c.sightings as unknown as { crop_path: string } | null;
    const photo_url = sighting?.crop_path ? signedUrlMap.get(sighting.crop_path) ?? null : null;
    items.push({
      animal_id: c.animal_id,
      species: a.species,
      collected: true,
      name: a.is_protected ? null : a.name,
      coat_color: a.coat_color,
      photo_url,
      ear_notch: a.ear_notch,
      sex: a.sex,
      unlocked_at: c.unlocked_at,
    });
  }

  // 5. Add nearby uncollected (not already collected)
  const uncollectedNearby = [...nearbyAnimalIds].filter(id => !collectedIds.has(id));
  if (uncollectedNearby.length > 0) {
    let uncollectedQ = db
      .from("animals")
      .select("id, species, coat_color")
      .in("id", uncollectedNearby);
    if (!SHOW_DEMO) uncollectedQ = uncollectedQ.eq("is_demo", false);
    const { data: uncollectedAnimals } = await uncollectedQ;

    for (const a of uncollectedAnimals ?? []) {
      items.push({ animal_id: a.id, species: a.species, collected: false, coat_color: a.coat_color });
    }
  }

  // Sort: collected first, then by unlocked_at desc
  items.sort((a, b) => {
    if (a.collected !== b.collected) return a.collected ? -1 : 1;
    if (a.unlocked_at && b.unlocked_at) return b.unlocked_at.localeCompare(a.unlocked_at);
    return 0;
  });

  const total = items.length;
  return NextResponse.json({ items, total }, {
    headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" },
  });
}
