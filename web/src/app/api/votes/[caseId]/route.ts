import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

// SPEC §5.4: agree=true → 同意, agree=false → 不是, agree=null → 看不出來
// 通過：同意 >= 2，且（無反對 OR 同意 > 反對）
// 轉機構：反對 >= 同意（有反對票時）
// 時間到：由 cron /api/cron/escalate-votes 處理（12h）

async function resolveCase(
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

  // 收藏者總數（排除 sighting 上傳者）— 決定 1 人特例（SPEC §5.4）
  const { count: collectorCount } = await db
    .from("collections")
    .select("animal_id", { count: "exact", head: true })
    .eq("animal_id", animalId)
    .neq("user_id", sightingUserId);

  const onlyOneCollector = (collectorCount ?? 0) <= 1;

  // 1 位收藏者：該 1 票同意即通過；多位收藏者：≥2 票且同意>反對
  const shouldPass = onlyOneCollector
    ? agreeCount >= 1 && disagreeCount === 0
    : agreeCount >= 2 && (disagreeCount === 0 || agreeCount > disagreeCount);
  const shouldEscalate = disagreeCount > 0 && disagreeCount >= agreeCount;

  if (!shouldPass && !shouldEscalate) return "open";

  if (shouldPass) {
    await db.from("vote_cases").update({ status: "passed" }).eq("id", caseId);
    await db.from("sightings").update({ status: "confirmed" }).eq("id", sightingId);

    // 建立收藏（若尚無）
    const { data: existing } = await db
      .from("collections")
      .select("animal_id")
      .eq("user_id", sightingUserId)
      .eq("animal_id", animalId)
      .maybeSingle();

    if (!existing) {
      await db.from("collections").insert({
        user_id: sightingUserId,
        animal_id: animalId,
        first_sighting_id: sightingId,
      });
    }

    // 上傳者得點
    await db.from("points_ledger").insert({
      user_id: sightingUserId,
      sighting_id: sightingId,
      reason: "sighting_confirmed",
      points: 10,
    });

    // provisional 動物在第二位使用者目擊確認後變 active（SPEC §5.5）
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

  // 反對 >= 同意 → 轉機構裁定
  await db.from("vote_cases").update({ status: "escalated" }).eq("id", caseId);
  return "escalated";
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

  const { data: voteCase } = await db
    .from("vote_cases")
    .select("id, animal_id, sighting_id, status")
    .eq("id", caseId)
    .maybeSingle();

  if (!voteCase) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (voteCase.status !== "open") return NextResponse.json({ error: "Case is not open" }, { status: 409 });

  // 驗證使用者已收藏此動物
  const { data: collection } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id)
    .eq("animal_id", voteCase.animal_id)
    .maybeSingle();

  if (!collection) return NextResponse.json({ error: "Not collected" }, { status: 403 });

  // 不能投自己上傳的 sighting
  const { data: sighting } = await db
    .from("sightings")
    .select("user_id")
    .eq("id", voteCase.sighting_id)
    .maybeSingle();

  if (!sighting) return NextResponse.json({ error: "Sighting not found" }, { status: 404 });
  if (sighting.user_id === user.id) {
    return NextResponse.json({ error: "Cannot vote on own sighting" }, { status: 403 });
  }

  // 防止重複投票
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

  // 投票者得點（看不出來不得點）
  if (body.agree !== null) {
    await db.from("points_ledger").insert({
      user_id: user.id,
      sighting_id: voteCase.sighting_id,
      reason: "vote_contributed",
      points: 5,
    });
  }

  const caseResult = await resolveCase(
    db,
    caseId,
    voteCase.animal_id,
    sighting.user_id,
    voteCase.sighting_id,
  );

  return NextResponse.json({ result: "voted", case_status: caseResult });
}
