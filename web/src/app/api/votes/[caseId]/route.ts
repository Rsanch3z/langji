import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

// SPEC §5.4 confirm_match: agree >= 2 且同意 > 反對 → 通過
// SPEC §5.6 detach:        agree >= 3 且 agree/total >= 2/3 → 移出
// 轉機構/時間到：由 cron /api/cron/escalate-votes 處理

async function resolveConfirmMatch(
  db: ReturnType<typeof createServiceSupabase>,
  caseId: string,
  animalId: string,
  sightingUserId: string,
  sightingId: string,
) {
  const { data: allVotes } = await db
    .from("votes")
    .select("agree")
    .eq("case_id", caseId);

  const agreeCount = (allVotes ?? []).filter(v => v.agree === true).length;
  const disagreeCount = (allVotes ?? []).filter(v => v.agree === false).length;

  const { count: collectorCount } = await db
    .from("collections")
    .select("animal_id", { count: "exact", head: true })
    .eq("animal_id", animalId)
    .neq("user_id", sightingUserId);

  const onlyOneCollector = (collectorCount ?? 0) <= 1;

  const shouldPass = onlyOneCollector
    ? agreeCount >= 1 && disagreeCount === 0
    : agreeCount >= 2 && (disagreeCount === 0 || agreeCount > disagreeCount);
  const shouldEscalate = disagreeCount > 0 && disagreeCount >= agreeCount;

  if (!shouldPass && !shouldEscalate) return "open";

  if (shouldPass) {
    await db.from("vote_cases").update({ status: "passed" }).eq("id", caseId);
    await db.from("sightings").update({ status: "confirmed" }).eq("id", sightingId);

    const { data: existingColl } = await db
      .from("collections")
      .select("animal_id")
      .eq("user_id", sightingUserId)
      .eq("animal_id", animalId)
      .maybeSingle();

    if (!existingColl) {
      await db.from("collections").insert({
        user_id: sightingUserId,
        animal_id: animalId,
        first_sighting_id: sightingId,
      });
    }

    await db.from("points_ledger").insert({
      user_id: sightingUserId,
      sighting_id: sightingId,
      reason: "sighting_confirmed",
      points: 10,
    });

    const { data: animal } = await db
      .from("animals")
      .select("status, created_by")
      .eq("id", animalId)
      .maybeSingle();

    if (animal?.status === "provisional" && animal.created_by !== sightingUserId) {
      await db.from("animals").update({ status: "active" }).eq("id", animalId);
    }

    return "passed";
  }

  await db.from("vote_cases").update({ status: "escalated" }).eq("id", caseId);
  return "escalated";
}

async function resolveDetach(
  db: ReturnType<typeof createServiceSupabase>,
  caseId: string,
  animalId: string,
  sightingUserId: string,
  sightingId: string,
) {
  const { data: allVotes } = await db
    .from("votes")
    .select("agree")
    .eq("case_id", caseId);

  const agreeCount = (allVotes ?? []).filter(v => v.agree === true).length;
  const disagreeCount = (allVotes ?? []).filter(v => v.agree === false).length;
  const totalDecisive = agreeCount + disagreeCount;

  // SPEC §5.6: 至少 3 票，且同意比例達三分之二以上
  const shouldPass = agreeCount >= 3 && totalDecisive > 0 && agreeCount / totalDecisive >= 2 / 3;
  if (!shouldPass) return "open";

  await db.from("vote_cases").update({ status: "passed" }).eq("id", caseId);

  // 移出：清空 animal_id，狀態改 detached
  await db.from("sightings")
    .update({ status: "detached", animal_id: null })
    .eq("id", sightingId);

  // 寫 audit_log
  await db.from("audit_logs").insert({
    actor_id: null,
    action: "sighting_detached",
    target_type: "sighting",
    target_id: sightingId,
    before: { animal_id: animalId, status: "confirmed" },
    after: { animal_id: null, status: "detached", case_id: caseId },
  });

  // 上傳者對該動物是否還有其他已確認目擊 → 若無則撤銷收藏（SPEC §5.6 step 4）
  const { count: otherConfirmed } = await db
    .from("sightings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", sightingUserId)
    .eq("animal_id", animalId)
    .eq("status", "confirmed")
    .neq("id", sightingId);

  if ((otherConfirmed ?? 0) === 0) {
    await db.from("collections")
      .delete()
      .eq("user_id", sightingUserId)
      .eq("animal_id", animalId);

    // 收回點數（若有）
    await db.from("points_ledger").insert({
      user_id: sightingUserId,
      sighting_id: sightingId,
      reason: "sighting_detached",
      points: -10,
    });
  }

  return "passed";
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { caseId } = await params;
  const body = await request.json() as { agree: boolean | null };

  if (!("agree" in body)) {
    return NextResponse.json({ error: "Missing agree field" }, { status: 400 });
  }

  const db = createServiceSupabase();

  // 每日投票上限：100 次（SPEC §9 防濫用）
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: voteCount } = await db
    .from("votes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", since24h);
  if ((voteCount ?? 0) >= 100) {
    return NextResponse.json({ error: "每日投票上限 100 次，明天再試" }, { status: 429 });
  }

  const { data: voteCase } = await db
    .from("vote_cases")
    .select("id, animal_id, sighting_id, status, kind")
    .eq("id", caseId)
    .maybeSingle();

  if (!voteCase) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (voteCase.status !== "open") return NextResponse.json({ error: "Case is not open" }, { status: 409 });

  const { data: collection } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id)
    .eq("animal_id", voteCase.animal_id)
    .maybeSingle();

  if (!collection) return NextResponse.json({ error: "Not collected" }, { status: 403 });

  const { data: sighting } = await db
    .from("sightings")
    .select("user_id")
    .eq("id", voteCase.sighting_id)
    .maybeSingle();

  if (!sighting) return NextResponse.json({ error: "Sighting not found" }, { status: 404 });
  if (sighting.user_id === user.id) {
    return NextResponse.json({ error: "Cannot vote on own sighting" }, { status: 403 });
  }

  const { data: existingVote } = await db
    .from("votes")
    .select("case_id")
    .eq("user_id", user.id)
    .eq("case_id", caseId)
    .maybeSingle();

  if (existingVote) return NextResponse.json({ error: "Already voted" }, { status: 409 });

  await db.from("votes").insert({
    user_id: user.id,
    case_id: caseId,
    agree: body.agree,
  });

  if (body.agree !== null) {
    await db.from("points_ledger").insert({
      user_id: user.id,
      sighting_id: voteCase.sighting_id,
      reason: "vote_contributed",
      points: 5,
    });
  }

  const caseResult = voteCase.kind === "detach"
    ? await resolveDetach(db, caseId, voteCase.animal_id, sighting.user_id, voteCase.sighting_id)
    : await resolveConfirmMatch(db, caseId, voteCase.animal_id, sighting.user_id, voteCase.sighting_id);

  return NextResponse.json({ result: "voted", case_status: caseResult });
}
