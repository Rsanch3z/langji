import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const NEARBY_DEG = 0.14; // ~15 km bounding box (SPEC §5.5.1)
const SHOW_DEMO = process.env.SHOW_DEMO === "true";

function snapGrid(coord: number) {
  return Math.round(coord / 0.005) * 0.005;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const dφ = (lat2 - lat1) * Math.PI / 180;
  const dλ = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

type SightingRow = {
  id: string;
  animal_id: string | null;
  lat: number;
  lng: number;
  crop_path: string | null;
  taken_at: string;
};

export async function GET(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  let userLat = parseFloat(searchParams.get("lat") ?? "");
  let userLng = parseFloat(searchParams.get("lng") ?? "");

  const db = createServiceSupabase();

  // 沒有傳座標時，以最近一次拍照地點為中心（SPEC §5.5.1）
  if (isNaN(userLat) || isNaN(userLng)) {
    const { data: last } = await db
      .from("sightings")
      .select("lat, lng")
      .eq("user_id", user.id)
      .eq("status", "confirmed")
      .order("taken_at", { ascending: false })
      .limit(1)
      .single();
    if (last) { userLat = last.lat; userLng = last.lng; }
  }

  const hasLocation = !isNaN(userLat) && !isNaN(userLng);

  const { data: myCollections } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id);
  const myAnimalIds = new Set((myCollections ?? []).map(c => c.animal_id));

  // 1. 已收藏動物的目擊（不限距離）
  let collectedSightings: SightingRow[] = [];
  if (myAnimalIds.size > 0) {
    let q = db
      .from("sightings")
      .select("id, animal_id, lat, lng, crop_path, taken_at")
      .eq("status", "confirmed")
      .eq("kind", "field")
      .in("animal_id", [...myAnimalIds])
      .order("taken_at", { ascending: false });
    if (!SHOW_DEMO) q = q.eq("is_demo", false);
    const { data } = await q;
    collectedSightings = (data ?? []) as SightingRow[];
  }

  // 2. 15km 內未收藏動物的目擊（需要位置，SPEC §5.5.1 不顯示全台剪影）
  let uncollectedSightings: SightingRow[] = [];
  if (hasLocation) {
    let q = db
      .from("sightings")
      .select("id, animal_id, lat, lng, crop_path, taken_at")
      .eq("status", "confirmed")
      .eq("kind", "field")
      .not("animal_id", "is", null)
      .gte("lat", userLat - NEARBY_DEG)
      .lte("lat", userLat + NEARBY_DEG)
      .gte("lng", userLng - NEARBY_DEG)
      .lte("lng", userLng + NEARBY_DEG)
      .order("taken_at", { ascending: false });
    if (!SHOW_DEMO) q = q.eq("is_demo", false);
    const { data } = await q;
    uncollectedSightings = ((data ?? []) as SightingRow[]).filter(
      s => s.animal_id && !myAnimalIds.has(s.animal_id)
    );
  }

  const allSightings = [...collectedSightings, ...uncollectedSightings];

  const animalIds = [...new Set(allSightings.map(s => s.animal_id as string))];
  let animalsQ = db.from("animals").select("id, species, name, coat_color, status, is_protected").in("id", animalIds);
  if (!SHOW_DEMO) animalsQ = animalsQ.eq("is_demo", false);
  const { data: animalRows } = animalIds.length
    ? await animalsQ
    : { data: [] };
  const animalMap = new Map((animalRows ?? []).map(a => [a.id, a]));

  // 每隻動物最多取 5 筆，用於計算活動中心與半徑
  const sightingsByAnimal = new Map<string, SightingRow[]>();
  for (const s of allSightings) {
    if (!s.animal_id) continue;
    const arr = sightingsByAnimal.get(s.animal_id) ?? [];
    if (arr.length < 5) { arr.push(s); sightingsByAnimal.set(s.animal_id, arr); }
  }

  // 每隻動物的總目擊數與最近目擊時間（用於圓圈深淺，不限 5 筆）
  const countByAnimal = new Map<string, number>();
  const latestByAnimal = new Map<string, string>();
  for (const s of allSightings) {
    if (!s.animal_id) continue;
    countByAnimal.set(s.animal_id, (countByAnimal.get(s.animal_id) ?? 0) + 1);
    const existing = latestByAnimal.get(s.animal_id);
    if (!existing || s.taken_at > existing) latestByAnimal.set(s.animal_id, s.taken_at);
  }

  const markers: {
    animal_id: string;
    species: string;
    name: string | null;
    coat_color: string | null;
    lat: number;
    lng: number;
    radius_m: number;
    collected: boolean;
    photo_url: string | null;
    intensity: number;
  }[] = [];

  for (const [animalId, pts] of sightingsByAnimal) {
    const animal = animalMap.get(animalId);
    if (!animal) continue;
    if (!["active", "provisional"].includes(animal.status)) continue;
    const collected = myAnimalIds.has(animalId);
    if (animal.status === "provisional" && !collected) continue;
    const protected_ = animal.is_protected;

    const rawLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const rawLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;

    const spread = pts.map(p => haversineMeters(rawLat, rawLng, p.lat, p.lng));
    const radius_m = Math.max(150, ...spread);

    // 隱私網格處理（SPEC §8.1）
    const lat = protected_ ? Math.round(rawLat / 0.01) * 0.01 : collected ? rawLat : snapGrid(rawLat);
    const lng = protected_ ? Math.round(rawLng / 0.01) * 0.01 : collected ? rawLng : snapGrid(rawLng);

    let photo_url: string | null = null;
    if (collected) {
      const withPhoto = pts.find(p => p.crop_path);
      if (withPhoto?.crop_path) {
        const { data } = await db.storage.from("photos").createSignedUrl(withPhoto.crop_path, 3600);
        photo_url = data?.signedUrl ?? null;
      }
    }

    const count = countByAnimal.get(animalId) ?? 1;
    const latestAt = latestByAnimal.get(animalId);
    const daysOld = latestAt
      ? (Date.now() - new Date(latestAt).getTime()) / (1000 * 60 * 60 * 24)
      : 365;
    const countFactor = Math.min(1, count / 8);
    const timeFactor = Math.max(0.3, Math.exp(-daysOld / 90));
    const intensity = countFactor * 0.6 + timeFactor * 0.4;

    markers.push({ animal_id: animalId, species: animal.species, name: animal.is_protected ? null : animal.name, coat_color: (animal.coat_color !== "unknown" ? animal.coat_color : null) ?? null, lat, lng, radius_m, collected, photo_url, intensity });
  }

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

  return NextResponse.json({ markers, partners }, {
    headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" },
  });
}
