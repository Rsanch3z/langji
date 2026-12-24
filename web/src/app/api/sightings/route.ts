import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";

const AI_URL = process.env.AI_SERVICE_URL!;
const AI_KEY = process.env.AI_SERVICE_KEY!;

const NEARBY_DEG = { cat: 0.0045, dog: 0.018 };

export interface Detection {
  species: "cat" | "dog";
  confidence: number;
  box: { x1: number; y1: number; x2: number; y2: number };
}

/** 共用：embed + store embedding + find candidates + store match_candidates */
export async function embedAndMatch(
  db: ReturnType<typeof createServiceSupabase>,
  file: File,
  sightingId: string,
  species: "cat" | "dog",
  box: { x1: number; y1: number; x2: number; y2: number },
  lat: number,
  lng: number,
  ts: number,
  userId: string,
) {
  const embedForm = new FormData();
  embedForm.append("file", file);
  embedForm.append("x1", String(box.x1));
  embedForm.append("y1", String(box.y1));
  embedForm.append("x2", String(box.x2));
  embedForm.append("y2", String(box.y2));
  const embedRes = await fetch(`${AI_URL}/embed`, {
    method: "POST",
    headers: { "x-api-key": AI_KEY },
    body: embedForm,
  }).catch(() => null);

  if (!embedRes?.ok) return { error: "embed_failed", candidate_count: 0 };

  const embedData = await embedRes.json();
  const embedding: number[] = embedData.embedding;
  const modelVersion: string = embedData.model_version;
  const embeddingPg = `[${embedding.join(",")}]`;

  // 儲存裁切圖
  const cropPath = `sightings/${userId}/${ts}_crop.jpg`;
  if (embedData.crop_b64) {
    const cropBytes = Buffer.from(embedData.crop_b64 as string, "base64");
    await db.storage.from("photos").upload(cropPath, cropBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });
    await db.from("sightings").update({ crop_path: cropPath }).eq("id", sightingId);
  }

  await db.from("embeddings").insert({ sighting_id: sightingId, model_version: modelVersion, embedding: embeddingPg });

  const deg = NEARBY_DEG[species];
  const { data: candidates } = await db.rpc("find_candidates", {
    p_sighting_id: sightingId,
    p_species: species,
    p_embedding: embeddingPg,
    p_model_version: modelVersion,
    p_lat: lat,
    p_lng: lng,
    p_nearby_deg: deg,
  });

  if (candidates?.length) {
    await db.from("match_candidates").insert(
      (candidates as { animal_id: string; similarity: number; nearby: boolean }[]).map((c, i) => ({
        sighting_id: sightingId,
        animal_id: c.animal_id,
        rank: i + 1,
        similarity: c.similarity,
        nearby: c.nearby,
      }))
    );
  }

  return { candidate_count: candidates?.length ?? 0 };
}

export async function POST(request: NextRequest) {
  const supabaseAuth = await createServerSupabase();
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const form = await request.formData();
  const file = form.get("photo") as File | null;
  const lat = parseFloat(form.get("lat") as string);
  const lng = parseFloat(form.get("lng") as string);
  const locationSource = (form.get("location_source") as string) || "gps";
  const accuracyM = form.get("accuracy_m") ? parseFloat(form.get("accuracy_m") as string) : null;

  if (!file || isNaN(lat) || isNaN(lng)) {
    return NextResponse.json({ error: "Missing photo or location" }, { status: 400 });
  }

  // 每日上傳上限 30 次
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: todayCount } = await db
    .from("sightings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("taken_at", since24h);
  if ((todayCount ?? 0) >= 30) {
    return NextResponse.json({ error: "每日上傳上限為 30 次，請明天再試" }, { status: 429 });
  }

  // AI 偵測
  const detectForm = new FormData();
  detectForm.append("file", file);
  const detectRes = await fetch(`${AI_URL}/detect`, {
    method: "POST",
    headers: { "x-api-key": AI_KEY },
    body: detectForm,
  }).catch(() => null);

  if (!detectRes?.ok) {
    return NextResponse.json({ error: "AI service unavailable" }, { status: 503 });
  }
  const detectData = await detectRes.json() as { detections: Detection[] };
  if (!detectData.detections?.length) {
    return NextResponse.json({ error: "no_animal", message: "偵測不到貓或狗，請重拍" }, { status: 422 });
  }

  // 移除 EXIF，壓縮存 Storage
  const rawBytes = Buffer.from(await file.arrayBuffer());
  const strippedBytes = await sharp(rawBytes).jpeg({ quality: 85 }).toBuffer();
  const ts = Date.now();
  const photoPath = `sightings/${user.id}/${ts}_orig.jpg`;
  const { error: uploadErr } = await db.storage
    .from("photos")
    .upload(photoPath, strippedBytes, { contentType: "image/jpeg", upsert: false });
  if (uploadErr) return NextResponse.json({ error: uploadErr.message }, { status: 500 });

  const topSpecies: "cat" | "dog" = detectData.detections[0].species;

  // 建立 sighting（photo 已存，crop 稍後更新）
  const { data: sighting, error: sightErr } = await db
    .from("sightings")
    .insert({
      user_id: user.id,
      species: topSpecies,
      photo_path: photoPath,
      lat,
      lng,
      accuracy_m: accuracyM,
      location_source: locationSource,
      taken_at: new Date().toISOString(),
      status: "draft",
    })
    .select("id")
    .single();
  if (sightErr) return NextResponse.json({ error: sightErr.message }, { status: 500 });

  const detections = detectData.detections;

  // 多隻：讓玩家選哪一隻（SPEC §5.1）
  if (detections.length > 1) {
    return NextResponse.json({
      sighting_id: sighting.id,
      needs_selection: true,
      detections,
    });
  }

  // 一隻：直接 embed + 找候選
  const { error: embedErr, candidate_count } = await embedAndMatch(
    db, file, sighting.id, topSpecies, detections[0].box, lat, lng, ts, user.id
  );
  if (embedErr) {
    return NextResponse.json({ error: embedErr }, { status: 503 });
  }

  return NextResponse.json({
    sighting_id: sighting.id,
    species: topSpecies,
    candidate_count,
    detections,
  });
}
