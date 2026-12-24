import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

// 未收藏動物的座標對齊到 0.005° 網格（SPEC 8.1，約 550×500m）
function snapGrid(coord: number) {
  return Math.round(coord / 0.005) * 0.005;
}

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 使用者收藏的動物 ID
  const { data: myCollections } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id);
  const myAnimalIds = new Set((myCollections ?? []).map(c => c.animal_id));

  // 最近一筆 confirmed sighting 的座標（依動物聚合）
  // 注意：不在此處過濾 animals.status，PostgREST join filter 在某些版本不穩定
  // 改在應用層判斷（下方 for loop）
  const { data: sightings } = await db
    .from("sightings")
    .select("animal_id, lat, lng, crop_path, taken_at, animals!inner(id, species, name, status, coat_color, is_protected)")
    .eq("status", "confirmed")
    .eq("kind", "field")
    .order("taken_at", { ascending: false });

  // 每隻動物只取最新一筆
  const seen = new Set<string>();
  const markers: {
    animal_id: string;
    species: string;
    name: string | null;
    lat: number;
    lng: number;
    collected: boolean;
    photo_url: string | null;
  }[] = [];

  for (const s of sightings ?? []) {
    if (!s.animal_id || seen.has(s.animal_id)) continue;
    seen.add(s.animal_id);

    const animal = s.animals as unknown as { id: string; species: string; name: string | null; status: string; is_protected: boolean };
    // 只顯示 active 和 provisional 動物
    if (!["active", "provisional"].includes(animal.status)) continue;
    const collected = myAnimalIds.has(s.animal_id);
    // SPEC §5.5: provisional animals only visible to their collector
    if (animal.status === "provisional" && !collected) continue;
    const protected_ = animal.is_protected;

    let photo_url: string | null = null;
    if (collected && s.crop_path) {
      const { data } = await db.storage.from("photos").createSignedUrl(s.crop_path, 3600);
      photo_url = data?.signedUrl ?? null;
    }

    // 受保護動物：1km 網格；未收藏：0.5km 網格（SPEC §8.1）
    const lat = protected_ ? Math.round(s.lat / 0.01) * 0.01 : collected ? s.lat : snapGrid(s.lat);
    const lng = protected_ ? Math.round(s.lng / 0.01) * 0.01 : collected ? s.lng : snapGrid(s.lng);

    markers.push({
      animal_id: s.animal_id,
      species: animal.species,
      name: animal.name,
      lat,
      lng,
      collected,
      photo_url,
    });
  }

  // 合作機構地點（已審核、有座標的）
  const { data: orgs } = await db
    .from("organizations")
    .select("id, name, org_type, lat, lng, address, phone")
    .eq("status", "approved")
    .not("lat", "is", null)
    .not("lng", "is", null);

  const partners = (orgs ?? []).map(o => ({
    org_id: o.id,
    name: o.name,
    org_type: o.org_type as string,
    lat: o.lat as number,
    lng: o.lng as number,
    address: o.address as string | null,
    phone: o.phone as string | null,
  }));

  // 暫時 debug：回傳原始 sightings 數量與第一筆資料
  const debugInfo = {
    sightings_raw: sightings?.length ?? -1,
    sightings_null: sightings === null,
    first_sighting: sightings?.[0] ? {
      animal_id: sightings[0].animal_id,
      status: sightings[0].status,
      kind: sightings[0].kind,
      animals_raw: JSON.stringify(sightings[0].animals),
    } : null,
  };

  return NextResponse.json({ markers, partners, debug: debugInfo });
}
