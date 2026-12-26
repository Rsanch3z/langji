import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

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

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  const { data: myCollections } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id);
  const myAnimalIds = new Set((myCollections ?? []).map(c => c.animal_id));

  const { data: sightings } = await db
    .from("sightings")
    .select("id, animal_id, lat, lng, crop_path, taken_at")
    .eq("status", "confirmed")
    .eq("kind", "field")
    .not("animal_id", "is", null)
    .order("taken_at", { ascending: false });

  const animalIds = [...new Set((sightings ?? []).map(s => s.animal_id as string))];
  const { data: animalRows } = animalIds.length
    ? await db.from("animals").select("id, species, name, status, is_protected").in("id", animalIds)
    : { data: [] };
  const animalMap = new Map((animalRows ?? []).map(a => [a.id, a]));

  // 每隻動物最多取 5 筆，用於計算活動中心與半徑
  const sightingsByAnimal = new Map<string, typeof sightings extends (infer T)[] | null ? T[] : never>();
  for (const s of sightings ?? []) {
    if (!s.animal_id) continue;
    const arr = sightingsByAnimal.get(s.animal_id) ?? [];
    if (arr.length < 5) { arr.push(s); sightingsByAnimal.set(s.animal_id, arr); }
  }

  const markers: {
    animal_id: string;
    species: string;
    name: string | null;
    lat: number;
    lng: number;
    radius_m: number;
    collected: boolean;
    photo_url: string | null;
  }[] = [];

  for (const [animalId, pts] of sightingsByAnimal) {
    const animal = animalMap.get(animalId);
    if (!animal) continue;
    if (!["active", "provisional"].includes(animal.status)) continue;
    const collected = myAnimalIds.has(animalId);
    if (animal.status === "provisional" && !collected) continue;
    const protected_ = animal.is_protected;

    // 計算活動中心（平均座標）
    const rawLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const rawLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;

    // 半徑 = 最遠目擊點距中心的距離，最小 150m
    const spread = pts.map(p => haversineMeters(rawLat, rawLng, p.lat, p.lng));
    const radius_m = Math.max(150, ...spread);

    // 隱私網格處理（SPEC §8.1）
    const lat = protected_ ? Math.round(rawLat / 0.01) * 0.01 : collected ? rawLat : snapGrid(rawLat);
    const lng = protected_ ? Math.round(rawLng / 0.01) * 0.01 : collected ? rawLng : snapGrid(rawLng);

    // 相片：用第一筆有 crop_path 的目擊
    let photo_url: string | null = null;
    if (collected) {
      const withPhoto = pts.find(p => p.crop_path);
      if (withPhoto?.crop_path) {
        const { data } = await db.storage.from("photos").createSignedUrl(withPhoto.crop_path, 3600);
        photo_url = data?.signedUrl ?? null;
      }
    }

    markers.push({ animal_id: animalId, species: animal.species, name: animal.name, lat, lng, radius_m, collected, photo_url });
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
    headers: { "Cache-Control": "no-store" },
  });
}
