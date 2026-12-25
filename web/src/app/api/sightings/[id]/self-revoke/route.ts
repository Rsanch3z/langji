import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

// SPEC §5.6: 上傳者可以自己撤回，不需要投票
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: sightingId } = await params;
  const db = createServiceSupabase();

  const { data: sighting } = await db
    .from("sightings")
    .select("id, user_id, animal_id, status")
    .eq("id", sightingId)
    .maybeSingle();

  if (!sighting) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (sighting.user_id !== user.id) return NextResponse.json({ error: "Not your sighting" }, { status: 403 });
  if (sighting.status !== "confirmed") return NextResponse.json({ error: "Only confirmed sightings can be revoked" }, { status: 409 });
  if (!sighting.animal_id) return NextResponse.json({ error: "No animal associated" }, { status: 409 });

  const animalId = sighting.animal_id;

  await db.from("sightings")
    .update({ status: "detached", animal_id: null })
    .eq("id", sightingId);

  await db.from("audit_logs").insert({
    actor_id: user.id,
    action: "sighting_self_revoked",
    target_type: "sighting",
    target_id: sightingId,
    before: { animal_id: animalId, status: "confirmed" },
    after: { animal_id: null, status: "detached" },
  });

  // 若沒有其他已確認目擊，撤銷收藏（SPEC §5.6 step 4）
  const { count: otherConfirmed } = await db
    .from("sightings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("animal_id", animalId)
    .eq("status", "confirmed")
    .neq("id", sightingId);

  if ((otherConfirmed ?? 0) === 0) {
    await db.from("collections")
      .delete()
      .eq("user_id", user.id)
      .eq("animal_id", animalId);

    await db.from("points_ledger").insert({
      user_id: user.id,
      sighting_id: sightingId,
      reason: "sighting_self_revoked",
      points: -10,
    });
  }

  return NextResponse.json({ ok: true });
}
