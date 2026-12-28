import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const period = searchParams.get("period") ?? "all"; // "month" | "all"

  const db = createServiceSupabase();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  // 發現榜：自己建立且已變成 active 的動物數（SPEC 5.9，排除示範資料）
  let foundQuery = db
    .from("animals")
    .select("created_by, profiles!inner(id, nickname, show_on_leaderboard)")
    .eq("status", "active")
    .eq("is_demo", false)
    .eq("profiles.show_on_leaderboard", true);
  if (period === "month") foundQuery = foundQuery.gte("created_at", monthStart.toISOString());
  const { data: foundRows } = await foundQuery;

  const foundMap: Record<string, { nickname: string; count: number; isMe: boolean }> = {};
  for (const row of foundRows ?? []) {
    if (!row.created_by) continue;
    const p = row.profiles as unknown as { id: string; nickname: string };
    if (!foundMap[row.created_by]) foundMap[row.created_by] = { nickname: p.nickname, count: 0, isMe: row.created_by === user.id };
    foundMap[row.created_by].count++;
  }
  const foundBoard = Object.values(foundMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  // 絕育榜：已驗證的絕育任務（SPEC 5.9，排除示範資料）
  let neuterQuery = db
    .from("trap_tasks")
    .select("trapper_id, profiles!inner(id, nickname, show_on_leaderboard)")
    .eq("verification", "verified")
    .eq("is_demo", false)
    .in("vet_outcome", ["neutered", "already_neutered", "chip_found"])
    .eq("profiles.show_on_leaderboard", true);
  if (period === "month") neuterQuery = neuterQuery.gte("created_at", monthStart.toISOString());
  const { data: neuterRows } = await neuterQuery;

  const neuterMap: Record<string, { nickname: string; count: number; isMe: boolean }> = {};
  for (const row of neuterRows ?? []) {
    const p = row.profiles as unknown as { id: string; nickname: string };
    if (!neuterMap[row.trapper_id]) neuterMap[row.trapper_id] = { nickname: p.nickname, count: 0, isMe: row.trapper_id === user.id };
    neuterMap[row.trapper_id].count++;
  }
  const neuterBoard = Object.values(neuterMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  // 自己的排名（即使不在前 20 也顯示）
  const meFound = foundMap[user.id] ?? null;
  const meNeuter = neuterMap[user.id] ?? null;

  return NextResponse.json({ found: foundBoard, neuter: neuterBoard, me: { found: meFound, neuter: meNeuter } });
}
