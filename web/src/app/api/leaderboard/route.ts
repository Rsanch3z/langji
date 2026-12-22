import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 發現榜：確認目擊次數最多的使用者
  const { data: found } = await db
    .from("sightings")
    .select("user_id, profiles!inner(nickname)")
    .eq("status", "confirmed")
    .eq("kind", "field");

  // 點數榜：總點數
  const { data: pts } = await db
    .from("points_ledger")
    .select("user_id, points, profiles!inner(nickname)");

  // 彙總發現榜
  const foundMap: Record<string, { nickname: string; count: number }> = {};
  for (const row of found ?? []) {
    if (!row.user_id) continue;
    const nick = (row.profiles as unknown as { nickname: string }).nickname;
    if (!foundMap[row.user_id]) foundMap[row.user_id] = { nickname: nick, count: 0 };
    foundMap[row.user_id].count++;
  }
  const foundBoard = Object.entries(foundMap)
    .map(([, v]) => v)
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  // 彙總點數榜
  const ptsMap: Record<string, { nickname: string; points: number }> = {};
  for (const row of pts ?? []) {
    const nick = (row.profiles as unknown as { nickname: string }).nickname;
    if (!ptsMap[row.user_id]) ptsMap[row.user_id] = { nickname: nick, points: 0 };
    ptsMap[row.user_id].points += row.points;
  }
  const ptsBoard = Object.entries(ptsMap)
    .map(([, v]) => v)
    .sort((a, b) => b.points - a.points)
    .slice(0, 20);

  return NextResponse.json({ found: foundBoard, points: ptsBoard });
}
