import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { caseId } = await params;
  const { agree } = await request.json() as { agree: boolean };

  if (typeof agree !== "boolean") {
    return NextResponse.json({ error: "Missing agree field" }, { status: 400 });
  }

  const db = createServiceSupabase();

  // 取 vote_case 資訊
  const { data: voteCase } = await db
    .from("vote_cases")
    .select("id, animal_id, sighting_id, status, kind")
    .eq("id", caseId)
    .single();

  if (!voteCase) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (voteCase.status !== "open") return NextResponse.json({ error: "Case is not open" }, { status: 409 });

  // 1. 驗證使用者已收藏 animal_id
  const { data: collection } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id)
    .eq("animal_id", voteCase.animal_id)
    .single();

  if (!collection) return NextResponse.json({ error: "Not collected" }, { status: 403 });

  // 2. 確認使用者不是 sighting 上傳者
  const { data: sighting } = await db
    .from("sightings")
    .select("user_id")
    .eq("id", voteCase.sighting_id)
    .single();

  if (!sighting) return NextResponse.json({ error: "Sighting not found" }, { status: 404 });
  if (sighting.user_id === user.id) return NextResponse.json({ error: "Cannot vote on own sighting" }, { status: 403 });

  // 3. 確認沒有重複投票
  const { data: existingVote } = await db
    .from("votes")
    .select("id")
    .eq("user_id", user.id)
    .eq("case_id", caseId)
    .single();

  if (existingVote) return NextResponse.json({ error: "Already voted" }, { status: 409 });

  // 4. 插入 votes 記錄
  const { error: insertErr } = await db
    .from("votes")
    .insert({
      user_id: user.id,
      case_id: caseId,
      agree,
    });

  if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 500 });

  // 5. 取所有投票，檢查是否達到通過條件
  const { data: allVotes } = await db
    .from("votes")
    .select("agree")
    .eq("case_id", caseId);

  const totalVotes = (allVotes ?? []).length;
  const agreeCount = (allVotes ?? []).filter(v => v.agree).length;
  const disagreeCount = totalVotes - agreeCount;

  let caseStatus: "open" | "passed" | "failed" = "open";

  if (totalVotes >= 2 && agreeCount / totalVotes >= 2 / 3) {
    // 通過
    caseStatus = "passed";

    // 更新 sighting.status = 'confirmed', vote_cases.status = 'passed'
    await db.from("sightings").update({ status: "confirmed" }).eq("id", voteCase.sighting_id);
    await db.from("vote_cases").update({ status: "passed" }).eq("id", caseId);

    // 建立 collections 記錄（如果還沒有）— 給 sighting 的上傳者
    const { data: existingCol } = await db
      .from("collections")
      .select("animal_id")
      .eq("user_id", sighting.user_id)
      .eq("animal_id", voteCase.animal_id)
      .single();

    if (!existingCol) {
      await db.from("collections").insert({
        user_id: sighting.user_id,
        animal_id: voteCase.animal_id,
        first_sighting_id: voteCase.sighting_id,
      });
    }

    // 建立 points_ledger — 上傳者和投票者各得 10 點
    const uploaderPoints = {
      user_id: sighting.user_id,
      points: 10,
      reason: "sighting_confirmed",
      ref_id: voteCase.sighting_id,
    };
    const voterPoints = {
      user_id: user.id,
      points: 10,
      reason: "vote_contributed",
      ref_id: caseId,
    };
    await db.from("points_ledger").insert([uploaderPoints, voterPoints]);

  } else if (totalVotes >= 2 && disagreeCount / totalVotes > 1 / 3 && disagreeCount >= 2) {
    // 失敗：不同意佔多數且票數足夠
    caseStatus = "failed";
    await db.from("vote_cases").update({ status: "failed" }).eq("id", caseId);
  }

  return NextResponse.json({ result: "voted", case_status: caseStatus });
}
