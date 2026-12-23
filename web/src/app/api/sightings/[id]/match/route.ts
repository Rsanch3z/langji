import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: sightingId } = await params;
  const { animal_id } = await request.json();
  if (!animal_id) return NextResponse.json({ error: "Missing animal_id" }, { status: 400 });

  const db = createServiceSupabase();

  // 確認是本人的 sighting
  const { data: sighting } = await db
    .from("sightings")
    .select("user_id, status")
    .eq("id", sightingId)
    .single();

  if (!sighting || sighting.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (sighting.status !== "draft") {
    return NextResponse.json({ error: "Already processed" }, { status: 409 });
  }

  // 確認候選存在
  const { data: candidate } = await db
    .from("match_candidates")
    .select("similarity")
    .eq("sighting_id", sightingId)
    .eq("animal_id", animal_id)
    .single();

  if (!candidate) return NextResponse.json({ error: "Invalid candidate" }, { status: 400 });

  // 更新 sighting → pending，連結到動物
  await db.from("sightings").update({
    status: "pending",
    animal_id,
    similarity: candidate.similarity,
  }).eq("id", sightingId);

  // 開 vote_case（confirm_match），12 小時後轉機構（SPEC §5.4）
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  const { data: voteCase, error: caseErr } = await db
    .from("vote_cases")
    .insert({
      sighting_id: sightingId,
      animal_id,
      kind: "confirm_match",
      status: "open",
      opened_by: user.id,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (caseErr || !voteCase) {
    // Roll back sighting status so user can retry
    await db.from("sightings").update({ status: "draft", animal_id: null, similarity: null }).eq("id", sightingId);
    return NextResponse.json({ error: "Failed to create review case" }, { status: 500 });
  }

  return NextResponse.json({ vote_case_id: voteCase.id, expires_at: expiresAt });
}
