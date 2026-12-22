import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 查詢使用者的收藏
  const { data: cols } = await db
    .from("collections")
    .select(`
      animal_id,
      unlocked_at,
      animals (
        id, species, name, status, ear_notch, sex,
        coat_color, is_protected
      ),
      sightings!first_sighting_id (
        crop_path
      )
    `)
    .eq("user_id", user.id);

  const collectedIds = new Set((cols ?? []).map((c) => c.animal_id));

  // 查詢所有已確認動物
  const { data: allAnimals } = await db
    .from("animals")
    .select("id, species, coat_color, is_protected")
    .in("status", ["active", "provisional"])
    .order("id", { ascending: true });

  // 建立收藏 Map
  const collectionMap = new Map<string, typeof cols extends (infer T)[] | null ? T : never>();
  for (const c of cols ?? []) {
    collectionMap.set(c.animal_id, c);
  }

  // 產生合併後的 items
  const items = await Promise.all((allAnimals ?? []).map(async (animal) => {
    if (collectedIds.has(animal.id)) {
      const c = collectionMap.get(animal.id)!;
      const sighting = c.sightings as unknown as { crop_path: string } | null;
      let photoUrl: string | null = null;
      if (sighting?.crop_path) {
        const { data } = await db.storage.from("photos").createSignedUrl(sighting.crop_path, 3600);
        photoUrl = data?.signedUrl ?? null;
      }
      const a = c.animals as unknown as {
        id: string; species: string; name: string | null; status: string;
        ear_notch: string; sex: string; coat_color: string; is_protected: boolean;
      };
      return {
        animal_id: c.animal_id,
        species: a.species,
        collected: true,
        name: a.is_protected ? null : a.name,
        coat_color: a.coat_color,
        photo_url: photoUrl,
        ear_notch: a.ear_notch,
        sex: a.sex,
        unlocked_at: c.unlocked_at,
      };
    } else {
      return {
        animal_id: animal.id,
        species: animal.species,
        collected: false,
        coat_color: animal.coat_color,
      };
    }
  }));

  return NextResponse.json({ items, total: items.length });
}
