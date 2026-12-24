import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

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

  // debug: 確認 sightings 資料表可讀
  const { data: dbgAll, error: dbgErr } = await db.from("sightings").select("id, status, kind, animal_id").limit(3);
  const debug = { total_sample: dbgAll?.length ?? -1, error: dbgErr?.message ?? null, first: dbgAll?.[0] ?? null };

  // 最近一筆 confirmed sighting 的座標（依動物聚合）
  // 兩支獨立查詢再 join，避免 sightings⇔animals 雙向 FK 導致 PostgREST 無法自動解析
  const { data: sightings } = await db
    .from("sightings")
    .select("id, animal_id, lat, lng, crop_path, taken_at")
    .eq("status", "confirmed")
    .eq("kind", "field")
    .not("animal_id", "is", null)
    .order("taken_at", { ascending: false });

  // 取出所有涉及的 animal_id，查詢對應動物資料
  const animalIds = [...new Set((sightings ?? []).map(s => s.animal_id as string))];
  const { data: animalRows } = animalIds.length
    ? await db.from("animals").select("id, species, name, status, is_protected").in("id", animalIds)
    : { data: [] };
  const animalMap = new Map((animalRows ?? []).map(a => [a.id, a]));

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
    const animal = animalMap.get(s.animal_id);
    if (!animal) continue;
    seen.add(s.animal_id);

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

  return NextResponse.json({ markers, partners, debug }, {
    headers: { "Cache-Control": "no-store" },
  });
}
