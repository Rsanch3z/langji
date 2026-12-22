import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 1. 取個人資料
  const { data: profile } = await db
    .from("profiles")
    .select("nickname, role, show_on_leaderboard")
    .eq("id", user.id)
    .single();

  // 2. 收藏數
  const { count: collectionsCount } = await db
    .from("collections")
    .select("animal_id", { count: "exact", head: true })
    .eq("user_id", user.id);

  // 3. 總點數
  const { data: pointsData } = await db
    .from("points_ledger")
    .select("points")
    .eq("user_id", user.id);

  const pointsTotal = (pointsData ?? []).reduce((sum, r) => sum + (r.points ?? 0), 0);

  // 4. 發現榜：自己建立且已 active 的動物數
  const { count: foundCount } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .eq("created_by", user.id)
    .in("status", ["active", "provisional"]);

  // 5. 絕育榜：已驗證絕育任務數
  const { count: neuterCount } = await db
    .from("trap_tasks")
    .select("id", { count: "exact", head: true })
    .eq("trapper_id", user.id)
    .eq("verification", "verified")
    .in("vet_outcome", ["neutered", "already_neutered", "chip_found"]);

  // 6. 徽章計算
  const badges: string[] = [];
  if ((foundCount ?? 0) >= 1) badges.push("first_find");
  if ((foundCount ?? 0) >= 10) badges.push("find_10");
  if ((neuterCount ?? 0) >= 1) badges.push("first_neuter");
  if ((neuterCount ?? 0) >= 5) badges.push("neuter_5");

  // neuter_tracker：絕育後有追蹤紀錄（trap_tasks 中有 follow_up 記錄）
  const { count: trackerCount } = await db
    .from("trap_tasks")
    .select("id", { count: "exact", head: true })
    .eq("trapper_id", user.id)
    .eq("verification", "verified")
    .not("follow_up_at", "is", null);
  if ((trackerCount ?? 0) >= 1) badges.push("neuter_tracker");

  // 7. 自己上傳、尚未 confirmed 的目擊
  const { data: pendingSightings } = await db
    .from("sightings")
    .select("id, species, taken_at, status, crop_path")
    .eq("user_id", user.id)
    .in("status", ["draft", "pending"])
    .order("taken_at", { ascending: false })
    .limit(20);

  const pendingWithUrls = await Promise.all((pendingSightings ?? []).map(async (s) => {
    let photoUrl: string | null = null;
    if (s.crop_path) {
      const { data } = await db.storage.from("photos").createSignedUrl(s.crop_path, 3600);
      photoUrl = data?.signedUrl ?? null;
    }
    return {
      sighting_id: s.id,
      species: s.species,
      taken_at: s.taken_at,
      status: s.status,
      photo_url: photoUrl,
    };
  }));

  return NextResponse.json({
    profile: {
      nickname: (profile as { nickname: string; role: string; show_on_leaderboard: boolean } | null)?.nickname ?? "使用者",
      role: (profile as { nickname: string; role: string; show_on_leaderboard: boolean } | null)?.role ?? "player",
      show_on_leaderboard: (profile as { nickname: string; role: string; show_on_leaderboard: boolean } | null)?.show_on_leaderboard ?? true,
    },
    stats: {
      collections_count: collectionsCount ?? 0,
      points_total: pointsTotal,
      found_count: foundCount ?? 0,
      neuter_count: neuterCount ?? 0,
    },
    badges,
    pending_sightings: pendingWithUrls,
  });
}
