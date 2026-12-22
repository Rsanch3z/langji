import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 使用者的收藏（SPEC：只有收藏的動物才能看照片和位置）
  const { data: cols } = await db
    .from("collections")
    .select(`
      animal_id,
      unlocked_at,
      animals (
        id, species, name, status, ear_notch, sex,
        coat_color, marks
      ),
      sightings!first_sighting_id (
        crop_path
      )
    `)
    .eq("user_id", user.id)
    .order("unlocked_at", { ascending: false });

  // 產生有時效的照片 URL（crop 圖）
  const result = await Promise.all((cols ?? []).map(async (c) => {
    const sighting = c.sightings as unknown as { crop_path: string } | null;
    let photoUrl: string | null = null;
    if (sighting?.crop_path) {
      const { data } = await db.storage.from("photos").createSignedUrl(sighting.crop_path, 3600);
      photoUrl = data?.signedUrl ?? null;
    }
    const animal = c.animals as unknown as {
      id: string; species: string; name: string | null; status: string;
      ear_notch: string; sex: string; coat_color: string; marks: string | null;
    };
    return {
      animal_id: c.animal_id,
      species: animal.species,
      name: animal.name,
      status: animal.status,
      ear_notch: animal.ear_notch,
      sex: animal.sex,
      coat_color: animal.coat_color,
      photo_url: photoUrl,
      unlocked_at: c.unlocked_at,
    };
  }));

  // 總動物數（所有 active/provisional）
  const { count: totalCount } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"]);

  return NextResponse.json({ collections: result, total: totalCount ?? 0 });
}
