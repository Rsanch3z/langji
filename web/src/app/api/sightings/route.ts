import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";

const AI_URL = process.env.AI_SERVICE_URL!;
const AI_KEY = process.env.AI_SERVICE_KEY!;

// 附近範圍（度）：貓 500m ≈ 0.0045°，狗 2km ≈ 0.018°
const NEARBY_DEG = { cat: 0.0045, dog: 0.018 };

export async function POST(request: NextRequest) {
  // 1. 驗證使用者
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

  // 2. 每日上傳上限 30 次（SPEC Q11）
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: todayCount } = await db
    .from("sightings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("taken_at", since24h);
  if ((todayCount ?? 0) >= 30) {
    return NextResponse.json({ error: "每日上傳上限為 30 次，請明天再試" }, { status: 429 });
  }

  // 3. 呼叫 AI 偵測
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
  const detectData = await detectRes.json();
  if (!detectData.detections?.length) {
    return NextResponse.json({ error: "no_animal", message: "偵測不到貓或狗，請重拍" }, { status: 422 });
  }

  const best = detectData.detections[0];
  const species: "cat" | "dog" = best.species;
  const { box } = best;

  // 3. 移除 EXIF，壓縮後存到 Supabase Storage（sharp 預設不保留 metadata）
  const rawBytes = Buffer.from(await file.arrayBuffer());
  const strippedBytes = await sharp(rawBytes).jpeg({ quality: 85 }).toBuffer();
  const ts = Date.now();
  const photoPath = `sightings/${user.id}/${ts}_orig.jpg`;
  const { error: uploadErr } = await db.storage
    .from("photos")
    .upload(photoPath, strippedBytes, { contentType: "image/jpeg", upsert: false });
  if (uploadErr) return NextResponse.json({ error: uploadErr.message }, { status: 500 });

  // 4. 呼叫 AI 產生特徵碼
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

  if (!embedRes?.ok) {
    return NextResponse.json({ error: "embed_failed" }, { status: 503 });
  }
  const embedData = await embedRes.json();
  const embedding: number[] = embedData.embedding;
  const modelVersion: string = embedData.model_version;

  // 儲存 AI 裁切圖（base64 → Buffer → Storage）
  const cropPath = `sightings/${user.id}/${ts}_crop.jpg`;
  if (embedData.crop_b64) {
    const cropBytes = Buffer.from(embedData.crop_b64, "base64");
    await db.storage.from("photos").upload(cropPath, cropBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });
  }

  // 5. 建立 sighting
  const { data: sighting, error: sightErr } = await db
    .from("sightings")
    .insert({
      user_id: user.id,
      species,
      photo_path: photoPath,
      crop_path: cropPath,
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

  // 6. 存向量
  const embeddingPg = `[${embedding.join(",")}]`;
  await db.from("embeddings").insert({
    sighting_id: sighting.id,
    model_version: modelVersion,
    embedding: embeddingPg,
  });

  // 7. 地點優先比對：先找附近，不足 5 隻再補全區
  const deg = NEARBY_DEG[species];
  const { data: candidates } = await db.rpc("find_candidates", {
    p_sighting_id: sighting.id,
    p_species: species,
    p_embedding: embeddingPg,
    p_model_version: modelVersion,
    p_lat: lat,
    p_lng: lng,
    p_nearby_deg: deg,
  });

  // 8. 把候選存進 match_candidates
  if (candidates?.length) {
    await db.from("match_candidates").insert(
      candidates.map((c: { animal_id: string; similarity: number; nearby: boolean }, i: number) => ({
        sighting_id: sighting.id,
        animal_id: c.animal_id,
        rank: i + 1,
        similarity: c.similarity,
        nearby: c.nearby,
      }))
    );
  }

  return NextResponse.json({
    sighting_id: sighting.id,
    species,
    candidate_count: candidates?.length ?? 0,
    detections: detectData.detections,
  });
}
