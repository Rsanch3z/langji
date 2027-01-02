import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const period = searchParams.get("period") ?? "all";
  const city = searchParams.get("city") ?? "";   // P6: 縣市篩選

  const db = createServiceSupabase();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  // 發現榜
  let foundQuery = db
    .from("animals")
    .select("created_by, profiles!inner(id, nickname, show_on_leaderboard)")
    .eq("status", "active")
    .eq("is_demo", false)
    .eq("profiles.show_on_leaderboard", true);
  if (period === "month") foundQuery = foundQuery.gte("created_at", monthStart.toISOString());
  if (city) foundQuery = foundQuery.eq("city", city);   // P6
  const { data: foundRows } = await foundQuery;

  const foundMap: Record<string, { userId: string; nickname: string; count: number; isMe: boolean }> = {};
  for (const row of foundRows ?? []) {
    if (!row.created_by) continue;
    const p = row.profiles as unknown as { id: string; nickname: string };
    if (!foundMap[row.created_by]) foundMap[row.created_by] = { userId: row.created_by, nickname: p.nickname, count: 0, isMe: row.created_by === user.id };
    foundMap[row.created_by].count++;
  }
  const foundBoard = Object.values(foundMap).sort((a, b) => b.count - a.count).slice(0, 20);

  // P5: 絕育榜 — neutered 需 verified；chip_found/already_neutered 本身即完成（直接 verified）
  let neuterQuery = db
    .from("trap_tasks")
    .select("trapper_id, profiles!inner(id, nickname, show_on_leaderboard)")
    .eq("verification", "verified")
    .eq("is_demo", false)
    .in("vet_outcome", ["neutered", "already_neutered", "chip_found"])
    .eq("profiles.show_on_leaderboard", true);
  if (period === "month") neuterQuery = neuterQuery.gte("created_at", monthStart.toISOString());
  if (city) neuterQuery = neuterQuery.eq("animals.city", city);  // P6: join through animal_id FK
  const { data: neuterRows } = await neuterQuery;

  const neuterMap: Record<string, { userId: string; nickname: string; count: number; isMe: boolean }> = {};
  for (const row of neuterRows ?? []) {
    const p = row.profiles as unknown as { id: string; nickname: string };
    if (!neuterMap[row.trapper_id]) neuterMap[row.trapper_id] = { userId: row.trapper_id, nickname: p.nickname, count: 0, isMe: row.trapper_id === user.id };
    neuterMap[row.trapper_id].count++;
  }
  const neuterBoard = Object.values(neuterMap).sort((a, b) => b.count - a.count).slice(0, 20);

  // P7: 查詢前 20 名的徽章
  const allUserIds = [...new Set([...foundBoard.map(r => r.userId), ...neuterBoard.map(r => r.userId)])];
  const badgeMap: Record<string, string[]> = {};
  if (allUserIds.length > 0) {
    const { data: badgeRows } = await db.from("badges").select("user_id, badge").in("user_id", allUserIds);
    for (const b of badgeRows ?? []) {
      if (!badgeMap[b.user_id]) badgeMap[b.user_id] = [];
      badgeMap[b.user_id].push(b.badge);
    }
  }

  const withBadges = (board: typeof foundBoard) =>
    board.map(({ userId, ...rest }) => ({ ...rest, badges: badgeMap[userId] ?? [] }));

  const meFound = foundMap[user.id] ?? null;
  const meNeuter = neuterMap[user.id] ?? null;

  return NextResponse.json({
    found: withBadges(foundBoard),
    neuter: withBadges(neuterBoard),
    me: { found: meFound, neuter: meNeuter },
  }, {
    headers: { "Cache-Control": "private, max-age=120, stale-while-revalidate=600" },
  });
}
