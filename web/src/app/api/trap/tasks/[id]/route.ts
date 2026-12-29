import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = createServiceSupabase();

  const { data: task, error } = await db
    .from("trap_tasks")
    .select("id, trapper_id, animal_id, status, verification, set_lat, set_lng, set_at, last_check_at, chip_result, vet_outcome, receipt_path, postop_path, release_lat, release_lng, released_at, created_at")
    .eq("id", id)
    .maybeSingle();

  if (error || !task) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (task.trapper_id !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data: events } = await db
    .from("trap_events")
    .select("id, from_status, to_status, photo_path, lat, lng, note, created_at")
    .eq("task_id", id)
    .order("created_at", { ascending: true });

  // Generate signed URLs for event photos
  const eventsWithUrls = await Promise.all(
    (events ?? []).map(async (e) => {
      let photo_url: string | null = null;
      if (e.photo_path) {
        const { data } = await db.storage.from("photos").createSignedUrl(e.photo_path, 3600);
        photo_url = data?.signedUrl ?? null;
      }
      return { ...e, photo_url };
    })
  );

  let animal: { id: string; species: string; name: string | null } | null = null;
  if (task.animal_id) {
    const { data: a } = await db.from("animals").select("id, species, name").eq("id", task.animal_id).maybeSingle();
    animal = a ?? null;
  }

  // S3: receipt_path / postop_path 轉簽名 URL，不回傳原始路徑
  const { receipt_path, postop_path, ...taskRest } = task;
  const [receiptSigned, postopSigned] = await Promise.all([
    receipt_path ? db.storage.from("photos").createSignedUrl(receipt_path, 3600) : { data: null },
    postop_path ? db.storage.from("photos").createSignedUrl(postop_path, 3600) : { data: null },
  ]);
  const taskWithUrls = {
    ...taskRest,
    receipt_url: receiptSigned.data?.signedUrl ?? null,
    postop_url: postopSigned.data?.signedUrl ?? null,
  };

  return NextResponse.json({ task: taskWithUrls, animal, events: eventsWithUrls });
}
