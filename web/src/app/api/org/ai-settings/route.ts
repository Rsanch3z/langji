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

export async function GET() {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const orgId = await getOrgId(user.id, db);
  if (!orgId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data: settings } = await db
    .from("org_ai_settings")
    .select("similarity_threshold, autoconfirm_threshold, updated_at")
    .eq("org_id", orgId)
    .maybeSingle();

  // 30 天辨識統計
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data: candidateStats } = await db
    .from("match_candidates")
    .select("similarity, sighting_id, sightings!inner(status, taken_at)")
    .gte("sightings.taken_at", since)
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

  return NextResponse.json({
    settings: {
      similarity_threshold: settings?.similarity_threshold ?? 0.72,
      autoconfirm_threshold: settings?.autoconfirm_threshold ?? 0.90,
      updated_at: settings?.updated_at ?? null,
    },
    stats: {
      total_with_candidates: total,
      confirmed_matches: confirmed,
      match_rate: total > 0 ? Math.round((confirmed / total) * 100) : null,
      avg_top_similarity: avgSimilarity !== null ? Math.round(avgSimilarity * 100) / 100 : null,
      period_days: 30,
    },
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const orgId = await getOrgId(user.id, db);
  if (!orgId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const updates: Record<string, unknown> = { org_id: orgId, updated_at: new Date().toISOString() };

  if (typeof body.similarity_threshold === "number") {
    if (body.similarity_threshold < 0.5 || body.similarity_threshold > 0.99) {
      return NextResponse.json({ error: "similarity_threshold 需在 0.50–0.99 之間" }, { status: 400 });
    }
    updates.similarity_threshold = body.similarity_threshold;
  }
  if (typeof body.autoconfirm_threshold === "number") {
    if (body.autoconfirm_threshold < 0.7 || body.autoconfirm_threshold > 0.99) {
      return NextResponse.json({ error: "autoconfirm_threshold 需在 0.70–0.99 之間" }, { status: 400 });
    }
    updates.autoconfirm_threshold = body.autoconfirm_threshold;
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
