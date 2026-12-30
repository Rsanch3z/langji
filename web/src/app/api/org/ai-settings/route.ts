import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

async function getOrgId(userId: string, db: ReturnType<typeof createServiceSupabase>) {
  const { data } = await db
    .from("profiles")
    .select("role, org_id")
    .eq("id", userId)
    .single();
  if (!data || !["org", "admin"].includes(data.role)) return null;
  return data.org_id as string | null;
}

async function checkAiPaused(): Promise<boolean> {
  const aiUrl = process.env.AI_SERVICE_URL;
  if (!aiUrl) return false;
  try {
    const parsed = new URL(aiUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const res = await fetch(`${parsed.origin}/health`, { method: "HEAD", signal: AbortSignal.timeout(2000) });
    return !res.ok;
  } catch {
    return true;
  }
}

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const orgId = await getOrgId(user.id, db);
  if (!orgId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [aiPaused, settingsResult] = await Promise.all([
    checkAiPaused(),
    db.from("org_ai_settings")
      .select("similarity_threshold, autoconfirm_threshold, updated_at")
      .eq("org_id", orgId)
      .maybeSingle(),
  ]);
  const settings = settingsResult.data;

  // 30-day stats filtered to this org's users' sightings
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data: orgUsers } = await db
    .from("profiles")
    .select("id")
    .eq("org_id", orgId);

  const orgUserIds = (orgUsers ?? []).map(u => (u as { id: string }).id);

  let stats = null;
  if (orgUserIds.length > 0) {
    const { data: orgSightings } = await db
      .from("sightings")
      .select("id")
      .in("user_id", orgUserIds)
      .gte("taken_at", since);

    const sightingIds = (orgSightings ?? []).map(s => (s as { id: string }).id);

    if (sightingIds.length > 0) {
      const { data: candidateStats } = await db
        .from("match_candidates")
        .select("similarity, sighting_id, sightings!inner(status, taken_at)")
        .in("sighting_id", sightingIds)
        .eq("rank", 1);

      const rows = (candidateStats ?? []) as unknown as Array<{
        similarity: number;
        sighting_id: string;
        sightings: { status: string; taken_at: string };
      }>;

      const total = rows.length;
      const confirmed = rows.filter(r => r.sightings.status === "confirmed").length;
      const avgSimilarity = total > 0
        ? rows.reduce((s, r) => s + r.similarity, 0) / total
        : null;

      stats = {
        total_with_candidates: total,
        confirmed_matches: confirmed,
        match_rate: total > 0 ? Math.round((confirmed / total) * 100) : null,
        avg_top_similarity: avgSimilarity !== null ? Math.round(avgSimilarity * 100) / 100 : null,
        period_days: 30,
      };
    }
  }

  return NextResponse.json({
    settings: {
      similarity_threshold: settings?.similarity_threshold ?? 0.72,
      autoconfirm_threshold: settings?.autoconfirm_threshold ?? 0.90,
      updated_at: settings?.updated_at ?? null,
    },
    stats,
    ai_paused: aiPaused,
  }, { headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" } });
}

export async function PATCH(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const orgId = await getOrgId(user.id, db);
  if (!orgId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;

  // Read current values to validate cross-field constraint
  const { data: current } = await db
    .from("org_ai_settings")
    .select("similarity_threshold, autoconfirm_threshold")
    .eq("org_id", orgId)
    .maybeSingle();

  const updates: Record<string, unknown> = { org_id: orgId, updated_at: new Date().toISOString() };

  let newSim = current?.similarity_threshold ?? 0.72;
  let newAuto = current?.autoconfirm_threshold ?? 0.90;

  if (typeof body.similarity_threshold === "number") {
    if (!Number.isFinite(body.similarity_threshold) || body.similarity_threshold < 0.5 || body.similarity_threshold > 0.99) {
      return NextResponse.json({ error: "similarity_threshold 需在 0.50–0.99 之間" }, { status: 400 });
    }
    newSim = body.similarity_threshold;
    updates.similarity_threshold = newSim;
  }
  if (typeof body.autoconfirm_threshold === "number") {
    if (!Number.isFinite(body.autoconfirm_threshold) || body.autoconfirm_threshold < 0.7 || body.autoconfirm_threshold > 0.99) {
      return NextResponse.json({ error: "autoconfirm_threshold 需在 0.70–0.99 之間" }, { status: 400 });
    }
    newAuto = body.autoconfirm_threshold;
    updates.autoconfirm_threshold = newAuto;
  }

  if (newAuto <= newSim) {
    return NextResponse.json({ error: "高相似度門檻必須大於候選門檻" }, { status: 400 });
  }

  const { error } = await db
    .from("org_ai_settings")
    .upsert(updates, { onConflict: "org_id" });

  if (error) {
    console.error("org/ai-settings PATCH error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
