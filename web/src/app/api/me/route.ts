import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 7 個互相獨立的 DB 查詢全部並行
  const [
    { data: profile },
    { count: collectionsCount },
    { data: pointsData },
    { count: foundCount },
    { count: neuterCount },
    { count: trackerCount },
    { data: pendingSightings },
  ] = await Promise.all([
    db.from("profiles").select("nickname, role, show_on_leaderboard, avatar_path").eq("id", user.id).single(),
    db.from("collections").select("animal_id", { count: "exact", head: true }).eq("user_id", user.id),
    db.from("points_ledger").select("points").eq("user_id", user.id),
    db.from("animals").select("id", { count: "exact", head: true }).eq("created_by", user.id).in("status", ["active", "provisional"]),
    db.from("trap_tasks").select("id", { count: "exact", head: true }).eq("trapper_id", user.id).eq("verification", "verified").in("vet_outcome", ["neutered", "already_neutered", "chip_found"]),
    db.from("trap_tasks").select("id", { count: "exact", head: true }).eq("trapper_id", user.id).eq("verification", "verified").not("follow_up_at", "is", null),
    db.from("sightings").select("id, species, taken_at, status, crop_path").eq("user_id", user.id).in("status", ["draft", "pending"]).order("taken_at", { ascending: false }).limit(20),
  ]);

  const badges: string[] = [];
  if ((foundCount ?? 0) >= 1) badges.push("first_find");
  if ((foundCount ?? 0) >= 10) badges.push("find_10");
  if ((neuterCount ?? 0) >= 1) badges.push("first_neuter");
  if ((neuterCount ?? 0) >= 5) badges.push("neuter_5");
  if ((trackerCount ?? 0) >= 1) badges.push("neuter_tracker");

  const pointsTotal = (pointsData ?? []).reduce((sum, r) => sum + (r.points ?? 0), 0);

  type ProfileRow = { nickname: string; role: string; show_on_leaderboard: boolean; avatar_path: string | null } | null;
  const p = profile as ProfileRow;

  // 簽名 URL（avatar + pending 目擊）並行
  const [pendingWithUrls, avatarResult] = await Promise.all([
    Promise.all((pendingSightings ?? []).map(async (s) => {
      let photoUrl: string | null = null;
      if (s.crop_path) {
        const { data } = await db.storage.from("photos").createSignedUrl(s.crop_path, 3600);
        photoUrl = data?.signedUrl ?? null;
      }
      return { sighting_id: s.id, species: s.species, taken_at: s.taken_at, status: s.status, photo_url: photoUrl };
    })),
    p?.avatar_path
      ? db.storage.from("photos").createSignedUrl(p.avatar_path, 3600)
      : Promise.resolve({ data: null }),
  ]);

  const avatarUrl = (avatarResult as { data: { signedUrl?: string } | null }).data?.signedUrl ?? null;

  return NextResponse.json({
    profile: {
      nickname: p?.nickname ?? "使用者",
      role: p?.role ?? "player",
      show_on_leaderboard: p?.show_on_leaderboard ?? true,
      avatar_url: avatarUrl,
    },
    stats: {
      collections_count: collectionsCount ?? 0,
      points_total: pointsTotal,
      found_count: foundCount ?? 0,
      neuter_count: neuterCount ?? 0,
    },
    badges,
    pending_sightings: pendingWithUrls,
  }, {
    headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" },
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const form = await request.formData();
  const nickname = form.get("nickname") as string | null;
  const avatarFile = form.get("avatar") as File | null;

  if (!nickname && !avatarFile) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const updates: Record<string, string> = {};

  if (nickname) {
    const trimmed = nickname.trim().slice(0, 20);
    if (trimmed.length < 1) return NextResponse.json({ error: "暱稱不可為空" }, { status: 400 });
    updates.nickname = trimmed;
  }

  if (avatarFile) {
    const bytes = await avatarFile.arrayBuffer();
    const avatarPath = `avatars/${user.id}.jpg`;
    const { error: uploadErr } = await db.storage.from("photos").upload(avatarPath, bytes, {
      contentType: "image/jpeg",
      upsert: true,
    });
    if (uploadErr) return NextResponse.json({ error: uploadErr.message }, { status: 500 });
    updates.avatar_path = avatarPath;
  }

  const { error } = await db
    .from("profiles")
    .upsert({ id: user.id, ...updates }, { onConflict: "id" });

  if (error) {
    console.error("me db error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 1. 匿名化目擊紀錄（保留資料，移除身份連結）
  await db.from("sightings").update({ user_id: null }).eq("user_id", user.id);

  // 2. 刪除收藏、投票、點數、誘捕員狀態
  await Promise.all([
    db.from("collections").delete().eq("user_id", user.id),
    db.from("votes").delete().eq("user_id", user.id),
    db.from("points_ledger").delete().eq("user_id", user.id),
    db.from("trapper_status").delete().eq("user_id", user.id),
    db.from("trap_interest").delete().eq("user_id", user.id),
  ]);

  // 3. 刪除頭像
  const { data: profile } = await db
    .from("profiles")
    .select("avatar_path")
    .eq("id", user.id)
    .single();
  if (profile?.avatar_path) {
    await db.storage.from("photos").remove([profile.avatar_path]);
  }

  // 4. 刪除個人資料
  await db.from("profiles").delete().eq("id", user.id);

  // 5. 刪除 Auth 帳號（需 service role admin API）
  await db.auth.admin.deleteUser(user.id);

  return NextResponse.json({ ok: true });
}
