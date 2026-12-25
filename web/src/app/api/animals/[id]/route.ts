import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1. 驗證使用者
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = createServiceSupabase();

  // 2. 確認使用者有收藏該動物
  const { data: collection } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id)
    .eq("animal_id", id)
    .single();

  if (!collection) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. 查詢動物資料
  const { data: animal, error: animalErr } = await db
    .from("animals")
    .select(
      "id, species, name, status, ear_notch, sex, coat_color, coat_pattern, body_size, marks, neuter_status, is_protected, created_at"
    )
    .eq("id", id)
    .single();

  if (animalErr || !animal) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // 4. 查詢已確認目擊（field 類型，依 taken_at 排序）
  const { data: sightingsRaw } = await db
    .from("sightings")
    .select("id, user_id, taken_at, lat, lng, crop_path, similarity")
    .eq("animal_id", id)
    .eq("status", "confirmed")
    .eq("kind", "field")
    .order("taken_at", { ascending: false });

  const sightingsList = sightingsRaw ?? [];

  // 5. 為每筆目擊產生 signed URL
  const sightings = await Promise.all(
    sightingsList.map(async (s) => {
      let cropUrl: string | null = null;
      if (s.crop_path) {
        const { data } = await db.storage
          .from("photos")
          .createSignedUrl(s.crop_path, 3600);
        cropUrl = data?.signedUrl ?? null;
      }
      // 受保護動物座標對齊 ~1km 網格（SPEC §8.1）
      const fuzz = animal.is_protected;
      return {
        id: s.id,
        taken_at: s.taken_at,
        lat: fuzz ? Math.round(s.lat / 0.01) * 0.01 : s.lat,
        lng: fuzz ? Math.round(s.lng / 0.01) * 0.01 : s.lng,
        crop_url: cropUrl,
        similarity: s.similarity,
        is_mine: s.user_id === user.id,
      };
    })
  );

  // 6. 主要照片：用最舊一筆目擊（first sighting）的 crop_url；若無則最新一筆
  let mainPhotoUrl: string | null = null;
  if (sightings.length > 0) {
    // sightings 是 desc 排序，最後一筆是最舊的
    const oldest = sightings[sightings.length - 1];
    mainPhotoUrl = oldest.crop_url ?? sightings[0].crop_url ?? null;
  }

  return NextResponse.json({
    animal,
    main_photo_url: mainPhotoUrl,
    sightings,
  });
}
