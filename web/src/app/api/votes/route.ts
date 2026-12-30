import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 1. 取 open vote_cases，JOIN sightings 取 crop_path 和上傳者
  const { data: cases, error } = await db
    .from("vote_cases")
    .select(`
      id,
      kind,
      animal_id,
      expires_at,
      sightings!inner (
        id,
        user_id,
        crop_path
      ),
      animals!inner (
        species,
        name
      )
    `)
    .eq("status", "open");

  if (error) {
    console.error("votes db error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }

  // 2. 過濾：使用者已收藏 animal_id
  const { data: myCollections } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id);

  const collectedAnimalIds = new Set((myCollections ?? []).map(c => c.animal_id));

  // 3. 過濾：使用者已投過的 case_ids
  const { data: myVotes } = await db
    .from("votes")
    .select("case_id")
    .eq("user_id", user.id);

  const votedCaseIds = new Set((myVotes ?? []).map(v => v.case_id));

  // 4. 取目前每個 case 的票數
  const caseIds = (cases ?? []).map(c => c.id);
  const { data: voteCountsRaw } = caseIds.length > 0
    ? await db.from("votes").select("case_id").in("case_id", caseIds)
    : { data: [] };

  const voteCounts: Record<string, number> = {};
  for (const v of voteCountsRaw ?? []) {
    voteCounts[v.case_id] = (voteCounts[v.case_id] ?? 0) + 1;
  }

  // 5. 篩選符合條件的 cases
  const eligible = (cases ?? []).filter(c => {
    const sighting = c.sightings as unknown as { user_id: string; crop_path: string };
    // 已收藏 + 不是上傳者 + 沒投過
    return (
      collectedAnimalIds.has(c.animal_id) &&
      sighting.user_id !== user.id &&
      !votedCaseIds.has(c.id)
    );
  });

  // 6. 為每個 case 產生 signed URL，並查詢 reference_photos
  const result = await Promise.all(eligible.map(async (c) => {
    const sighting = c.sightings as unknown as { user_id: string; crop_path: string };
    const animal = c.animals as unknown as { species: string; name: string | null };

    // 新照片 signed URL
    let newPhotoUrl: string | null = null;
    if (sighting.crop_path) {
      const { data } = await db.storage.from("photos").createSignedUrl(sighting.crop_path, 3600);
      newPhotoUrl = data?.signedUrl ?? null;
    }

    // 最近 3 張已確認 sightings 的 crop_path
    const { data: refSightings } = await db
      .from("sightings")
      .select("crop_path")
      .eq("animal_id", c.animal_id)
      .eq("status", "confirmed")
      .order("taken_at", { ascending: false })
      .limit(3);

    const referencePhotos: string[] = [];
    for (const s of refSightings ?? []) {
      if (s.crop_path) {
        const { data } = await db.storage.from("photos").createSignedUrl(s.crop_path, 3600);
        if (data?.signedUrl) referencePhotos.push(data.signedUrl);
      }
    }

    // 取 similarity（從 sightings 表）
    const { data: sightingData } = await db
      .from("sightings")
      .select("similarity")
      .eq("animal_id", c.animal_id)
      .order("taken_at", { ascending: false })
      .limit(1)
      .single();

    const similarity: number = (sightingData as { similarity: number | null } | null)?.similarity ?? 0;

    return {
      case_id: c.id,
      kind: c.kind,
      animal_id: c.animal_id,
      animal_species: animal.species,
      animal_name: animal.name,
      new_photo_url: newPhotoUrl,
      reference_photos: referencePhotos,
      similarity,
      expires_at: c.expires_at,
      vote_count: voteCounts[c.id] ?? 0,
    };
  }));

  return NextResponse.json({ cases: result });
}
