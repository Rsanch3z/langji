import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
  // 1. Auth
  const auth = await createServerSupabase();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 2. Role check
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. Total animals (active + provisional, 排除示範資料)
  const { count: total } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("is_demo", false);

  // 4. Neutered / intact counts (for rate: exclude unknown/possibly_intact, 排除示範資料)
  const { count: neutered } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("neuter_status", "confirmed_neutered")
    .eq("is_demo", false);

  const { count: intact } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("neuter_status", "confirmed_intact")
    .eq("is_demo", false);

  const totalAnimals = total ?? 0;
  const neuteredCount = neutered ?? 0;
  const intactCount = intact ?? 0;
  // SPEC §8.3: 絕育率 = 已確認絕育 / (已確認絕育 + 已確認未絕育)，不含狀態未知
  const knownCount = neuteredCount + intactCount;
  const neuteredPct = knownCount > 0 ? Math.round((neuteredCount / knownCount) * 100) : 0;
  const unknownCount = totalAnimals - knownCount;

  // 5. Monthly breakdown: verified trap tasks grouped by month (last 12 months)
  // We use created_at on trap_tasks where verification = 'verified'
  // Supabase doesn't support group-by directly, so we pull all verified tasks
  // in the last 12 months and group in JS
  const twelveMonthsAgo = new Date();
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 11);
  twelveMonthsAgo.setDate(1);
  twelveMonthsAgo.setHours(0, 0, 0, 0);

  const { data: trapTasks } = await db
    .from("trap_tasks")
    .select("created_at, vet_outcome")
    .eq("verification", "verified")
    .eq("is_demo", false)
    .gte("created_at", twelveMonthsAgo.toISOString());

  // Build monthly buckets
  const monthMap = new Map<string, { trap_count: number; neutered_count: number }>();
  // Pre-fill last 12 months
  for (let i = 11; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthMap.set(key, { trap_count: 0, neutered_count: 0 });
  }

  for (const task of trapTasks ?? []) {
    const d = new Date(task.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (monthMap.has(key)) {
      const bucket = monthMap.get(key)!;
      bucket.trap_count += 1;
      if (task.vet_outcome === "neutered") {
        bucket.neutered_count += 1;
      }
    }
  }

  const monthly = Array.from(monthMap.entries()).map(([month, counts]) => ({
    month,
    ...counts,
  }));

  return NextResponse.json({
    total_animals: totalAnimals,
    neutered: neuteredCount,
    neutered_pct: neuteredPct,
    unknown_count: unknownCount,
    monthly,
  });
}
