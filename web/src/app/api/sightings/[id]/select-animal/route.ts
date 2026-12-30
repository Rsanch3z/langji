import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { embedAndMatch } from "../../route";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: sightingId } = await params;
  const body = await request.json() as {
    species: "cat" | "dog";
    box: { x1: number; y1: number; x2: number; y2: number };
    file_path?: string;
  };

  const { x1, y1, x2, y2 } = body.box ?? {};
  if ([x1, y1, x2, y2].some(v => typeof v !== "number" || v < 0 || v > 20000 || isNaN(v))) {
    return NextResponse.json({ error: "Invalid box" }, { status: 400 });
  }
  if (x2 <= x1 || y2 <= y1) {
    return NextResponse.json({ error: "Invalid box dimensions" }, { status: 400 });
  }

  const db = createServiceSupabase();

  const { data: sighting } = await db
    .from("sightings")
    .select("user_id, status, species, lat, lng, photo_path, taken_at")
    .eq("id", sightingId)
    .single();

  if (!sighting || sighting.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (sighting.status !== "draft") {
    return NextResponse.json({ error: "Already processed" }, { status: 409 });
  }

  // Check no embedding yet (avoid duplicate)
  const { data: existing } = await db
    .from("embeddings")
    .select("sighting_id")
    .eq("sighting_id", sightingId)
    .maybeSingle();
  if (existing) return NextResponse.json({ error: "Already embedded" }, { status: 409 });

  // 更新 species 若玩家選的和最高信心不同
  const species: "cat" | "dog" = body.species;
  if (species !== sighting.species) {
    await db.from("sightings").update({ species }).eq("id", sightingId);
  }

  // 下載原始照片重新 embed（原圖已存在 Storage）
  const { data: signedData } = await db.storage
    .from("photos")
    .createSignedUrl(sighting.photo_path, 60);

  if (!signedData?.signedUrl) {
    return NextResponse.json({ error: "Cannot retrieve photo" }, { status: 500 });
  }

  const photoRes = await fetch(signedData.signedUrl).catch(() => null);
  if (!photoRes?.ok) return NextResponse.json({ error: "Photo fetch failed" }, { status: 500 });

  const photoBlob = await photoRes.blob();
  const photoFile = new File([photoBlob], "photo.jpg", { type: "image/jpeg" });

  const ts = new Date(sighting.taken_at as string).getTime();
  const { error: embedErr, reason, candidate_count } = await embedAndMatch(
    db, photoFile, sightingId, species, body.box,
    sighting.lat as number, sighting.lng as number, ts, user.id
  );

  if (embedErr === "quality_failed") {
    return NextResponse.json({ error: "quality_failed", reason }, { status: 422 });
  }
  if (embedErr) return NextResponse.json({ error: embedErr }, { status: 503 });

  return NextResponse.json({ candidate_count, species });
}
