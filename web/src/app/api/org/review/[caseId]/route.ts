import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  // 1. Auth
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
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

  const { caseId } = await params;

  // 3. Parse body
  const body = await request.json().catch(() => null);
  if (!body || !["pass", "reject"].includes(body.decision)) {
    return NextResponse.json({ error: "Invalid body: decision must be 'pass' or 'reject'" }, { status: 400 });
  }

  const { decision, note } = body as { decision: "pass" | "reject"; note?: string };

  // 4. Fetch case
  const { data: voteCase } = await db
    .from("vote_cases")
    .select("id, animal_id, sighting_id, status")
    .eq("id", caseId)
    .maybeSingle();

  if (!voteCase) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (voteCase.status !== "escalated") {
    return NextResponse.json({ error: "Case is not escalated" }, { status: 409 });
  }

  // 5. Fetch sighting uploader
  const { data: sighting } = await db
    .from("sightings")
    .select("user_id")
    .eq("id", voteCase.sighting_id)
    .maybeSingle();

  if (!sighting) return NextResponse.json({ error: "Sighting not found" }, { status: 404 });

  if (decision === "pass") {
    // Update vote_case status
    await db.from("vote_cases").update({ status: "passed" }).eq("id", caseId);
    // Update sighting status
    await db.from("sightings").update({ status: "confirmed" }).eq("id", voteCase.sighting_id);

    // Build collection (same logic as votes/[caseId] pass path)
    const { data: existing } = await db
      .from("collections")
      .select("animal_id")
      .eq("user_id", sighting.user_id)
      .eq("animal_id", voteCase.animal_id)
      .maybeSingle();

    if (!existing) {
      await db.from("collections").insert({
        user_id: sighting.user_id,
        animal_id: voteCase.animal_id,
        first_sighting_id: voteCase.sighting_id,
      });
    }

    // Award +10 points to uploader
    await db.from("points_ledger").insert({
      user_id: sighting.user_id,
      sighting_id: voteCase.sighting_id,
      reason: "sighting_confirmed",
      points: 10,
    });

    // provisional → active if second unique user
    const { data: animal } = await db
      .from("animals")
      .select("status, created_by")
      .eq("id", voteCase.animal_id)
      .maybeSingle();

    if (animal?.status === "provisional" && animal.created_by !== sighting.user_id) {
      await db.from("animals").update({ status: "active" }).eq("id", voteCase.animal_id);
    }
  } else {
    // reject
    await db.from("vote_cases").update({ status: "failed" }).eq("id", caseId);
    await db.from("sightings").update({ status: "detached" }).eq("id", voteCase.sighting_id);
  }

  // 6. Audit log
  await db.from("audit_logs").insert({
    actor_id: user.id,
    action: `org_review_${decision}`,
    target_type: "vote_case",
    target_id: caseId,
    before: { status: "escalated" },
    after: { status: decision === "pass" ? "passed" : "failed", note: note ?? null },
  });

  return NextResponse.json({ ok: true, decision });
}
