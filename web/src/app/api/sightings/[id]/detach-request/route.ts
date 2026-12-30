import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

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
    .select("id, animal_id, user_id, status")
    .eq("id", sightingId)
    .maybeSingle();

  if (!sighting) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (sighting.status !== "confirmed") return NextResponse.json({ error: "Only confirmed sightings can be reported" }, { status: 409 });
  if (!sighting.animal_id) return NextResponse.json({ error: "No animal associated" }, { status: 409 });

  // Uploader can self-revoke directly — opening a vote is for other collectors
  if (sighting.user_id === user.id) {
    return NextResponse.json({ error: "Use self-revoke to remove your own sighting" }, { status: 403 });
  }

  // Must have collected the animal
  const { data: collection } = await db
    .from("collections")
    .select("animal_id")
    .eq("user_id", user.id)
    .eq("animal_id", sighting.animal_id)
    .maybeSingle();

  if (!collection) return NextResponse.json({ error: "Not collected" }, { status: 403 });

  // Prevent duplicate open cases for the same sighting
  const { data: existing } = await db
    .from("vote_cases")
    .select("id")
    .eq("sighting_id", sightingId)
    .eq("kind", "detach")
    .eq("status", "open")
    .maybeSingle();

  if (existing) return NextResponse.json({ error: "Vote already open", case_id: existing.id }, { status: 409 });

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data: newCase, error } = await db
    .from("vote_cases")
    .insert({
      sighting_id: sightingId,
      animal_id: sighting.animal_id,
      kind: "detach",
      opened_by: user.id,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error) {
    console.error("detach-request db error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }

  await db.from("audit_logs").insert({
    actor_id: user.id,
    action: "detach_request_opened",
    target_type: "sighting",
    target_id: sightingId,
    after: { case_id: newCase.id },
  });

  return NextResponse.json({ case_id: newCase.id });
}
