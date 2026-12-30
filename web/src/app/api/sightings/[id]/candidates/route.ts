import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { applyPenalties, type Observations } from "@/lib/match-penalties";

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
    .select("user_id, species, crop_path, obs_sex, obs_ear_notch, obs_coat_color")
    .eq("id", sightingId)
    .single();

  if (!sighting || sighting.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // 前端可傳 query params 即時覆寫觀察值（供 match page 重排用）
  const sp = request.nextUrl.searchParams;
  const obs: Observations = {
    obs_sex:        sp.get("obs_sex")        ?? sighting.obs_sex        ?? null,
    obs_ear_notch:  sp.get("obs_ear_notch")  ?? sighting.obs_ear_notch  ?? null,
    obs_coat_color: sp.get("obs_coat_color") ?? sighting.obs_coat_color ?? null,
  };

  // Signed URL for user's own crop photo
  let myPhotoUrl: string | null = null;
  if (sighting.crop_path) {
    const { data } = await db.storage.from("photos").createSignedUrl(sighting.crop_path, 3600);
    myPhotoUrl = data?.signedUrl ?? null;
  }

  const { data: candidates } = await db
    .from("match_candidates")
    .select("animal_id, rank, similarity, nearby")
    .eq("sighting_id", sightingId)
    .order("rank");

  if (!candidates?.length) {
    return NextResponse.json({ candidates: [], my_photo_url: myPhotoUrl });
  }

  // Enrich + apply attribute penalties
  const enriched = await Promise.all(candidates.map(async (c) => {
    const { data: animal } = await db
      .from("animals")
      .select("name, coat_color, coat_pattern, species, sex, ear_notch")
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

    const { adj_similarity, conflicts } = applyPenalties(c.similarity, obs, {
      sex:        animal?.sex        ?? null,
      ear_notch:  animal?.ear_notch  ?? null,
      coat_color: animal?.coat_color ?? null,
    });

    return {
      animal_id:      c.animal_id,
      rank:           c.rank,
      similarity:     c.similarity,     // 原始相似度（方便 debug）
      adj_similarity,                   // 降分後的分數
      nearby:         c.nearby,
      conflicts,                        // ['sex', 'coat_color'] 等
      species:        animal?.species ?? sighting.species,
      name:           animal?.name ?? null,
      coat_color:     animal?.coat_color ?? null,
      coat_pattern:   animal?.coat_pattern ?? null,
      photo_url:      photoUrl,
    };
  }));

  // 依 adj_similarity 重新排序（nearby 優先不變）
  const sorted = enriched.sort((a, b) => {
    if (a.nearby !== b.nearby) return a.nearby ? -1 : 1;
    return b.adj_similarity - a.adj_similarity;
  });

  return NextResponse.json({
    candidates: sorted,
    my_photo_url: myPhotoUrl,
    obs,  // 回傳目前使用的觀察值，供前端顯示
  });
}
