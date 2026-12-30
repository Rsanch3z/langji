import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";
import { copy } from "@/lib/copy";

const AI_URL = process.env.AI_SERVICE_URL!;
const AI_KEY = process.env.AI_SERVICE_KEY!;

/** 地點優先半徑（公尺） — 貓 500 m、狗 2 km（SPEC §5.3.1） */
const NEARBY_M = { cat: 500, dog: 2000 } as const;

/** 舊版地點篩選（角度），供 embedAndMatch 向下相容用 */
const NEARBY_DEG_LEGACY = { cat: 0.0045, dog: 0.018 } as const;

export interface Detection {
  species: "cat" | "dog";
  confidence: number;
  box: { x1: number; y1: number; x2: number; y2: number };
}

interface QualityMetrics {
  confidence: number;
  box_min_px: number;
  blur_score: number | null;
  quality_score: number | null;
}

interface EmbedResponse {
  embedding: number[];
  embedding_version: string;
  embed_dim: number;
  crop_b64?: string;
  quality_metrics: QualityMetrics;
  quality_failed?: boolean;
  reason?: string;
}

/**
 * 向下相容 helper，供 select-animal route 使用（舊版多隻選擇流程）。
 * 使用 find_candidates v1（embeddings 表）。
 */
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
  confidence = 1.0,
): Promise<{ error?: string; reason?: string; candidate_count: number }> {
  const embedForm = new FormData();
  embedForm.append("file", file);
  embedForm.append("x1", String(box.x1));
  embedForm.append("y1", String(box.y1));
  embedForm.append("x2", String(box.x2));
  embedForm.append("y2", String(box.y2));
  embedForm.append("confidence", String(confidence));

  const embedRes = await fetch(`${AI_URL}/embed`, {
    method: "POST",
    headers: { "x-api-key": AI_KEY },
    body: embedForm,
  }).catch(() => null);

  if (!embedRes?.ok) return { error: "embed_failed", candidate_count: 0 };

  const embedData = await embedRes.json() as EmbedResponse;

  if (embedData.quality_failed) {
    return { error: "quality_failed", reason: embedData.reason, candidate_count: 0 };
  }

  const embedding = embedData.embedding;
  const modelVersion = embedData.embedding_version;
  const embeddingPg = `[${embedding.join(",")}]`;

  const cropPath = `sightings/${userId}/${ts}_crop.jpg`;
  if (embedData.crop_b64) {
    const cropBytes = Buffer.from(embedData.crop_b64, "base64");
    await db.storage.from("photos").upload(cropPath, cropBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });
    await db.from("sightings").update({ crop_path: cropPath }).eq("id", sightingId);
  }

  await db.from("embeddings").insert({
    sighting_id: sightingId,
    model_version: modelVersion,
    embedding: embeddingPg,
  });

  const { data: candidates } = await db.rpc("find_candidates", {
    p_sighting_id: sightingId,
    p_species: species,
    p_embedding: embeddingPg,
    p_model_version: modelVersion,
    p_lat: lat,
    p_lng: lng,
    p_nearby_deg: NEARBY_DEG_LEGACY[species],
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
  const obsSex       = (form.get("obs_sex")        as string | null) || null;
  const obsEarNotch  = (form.get("obs_ear_notch")  as string | null) || null;
  const obsCoatColor = (form.get("obs_coat_color") as string | null) || null;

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
    return NextResponse.json({ error: copy.capture.dailyLimit }, { status: 429 });
  }

  // 解析「玩家已選動物」的參數（多隻流程第二次呼叫）
  const hasSelection = !!form.get("selected_x1");
  type SelectedBox = { x1: number; y1: number; x2: number; y2: number; species: "cat" | "dog"; confidence: number };
  const selectedBox: SelectedBox | null = hasSelection ? {
    x1:         parseFloat(form.get("selected_x1") as string),
    y1:         parseFloat(form.get("selected_y1") as string),
    x2:         parseFloat(form.get("selected_x2") as string),
    y2:         parseFloat(form.get("selected_y2") as string),
    species:    form.get("selected_species") as "cat" | "dog",
    confidence: parseFloat((form.get("selected_confidence") as string) ?? "1"),
  } : null;

  // ── 決定要 embed 的框 ─────────────────────────────────────────────────────
  let activeBox: { x1: number; y1: number; x2: number; y2: number };
  let topSpecies: "cat" | "dog";
  let confidence: number;

  if (selectedBox) {
    // 多隻流程第二次呼叫：玩家已選好
    activeBox = selectedBox;
    topSpecies = selectedBox.species;
    confidence = selectedBox.confidence;
  } else {
    // 第一次呼叫：先偵測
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
    const detections = detectData.detections ?? [];

    if (!detections.length) {
      return NextResponse.json({
        error: "no_animal",
        message: copy.capture.qualityErrors.no_animal,
      }, { status: 422 });
    }

    // 多隻動物：回傳讓玩家選，不存任何資料（SPEC §5.1，補充決定 2+3）
    if (detections.length > 1) {
      return NextResponse.json({ needs_selection: true, detections });
    }

    activeBox  = detections[0].box;
    topSpecies = detections[0].species;
    confidence = detections[0].confidence;
  }

  // ── 品質檢查（在 AI 端的 /embed 內做）────────────────────────────────────
  const embedForm = new FormData();
  embedForm.append("file", file);
  embedForm.append("x1", String(activeBox.x1));
  embedForm.append("y1", String(activeBox.y1));
  embedForm.append("x2", String(activeBox.x2));
  embedForm.append("y2", String(activeBox.y2));
  embedForm.append("confidence", String(confidence));

  const embedRes = await fetch(`${AI_URL}/embed`, {
    method: "POST",
    headers: { "x-api-key": AI_KEY },
    body: embedForm,
  }).catch(() => null);

  if (!embedRes?.ok) {
    return NextResponse.json({ error: "AI service unavailable" }, { status: 503 });
  }

  const embedData = await embedRes.json() as EmbedResponse;

  // 品質未過：不存任何資料，直接回傳原因（補充決定 3）
  if (embedData.quality_failed) {
    const reason = embedData.reason ?? "unknown";
    return NextResponse.json({
      error: reason,
      message: copy.capture.qualityErrors[reason] ?? "照片品質不符，請重拍",
      quality_metrics: embedData.quality_metrics,
    }, { status: 422 });
  }

  // ── 品質通過 → 移除 EXIF → 存 Storage ─────────────────────────────────────
  const rawBytes = Buffer.from(await file.arrayBuffer());
  const strippedBytes = await sharp(rawBytes).jpeg({ quality: 85 }).toBuffer();
  const ts = Date.now();
  const photoPath = `sightings/${user.id}/${ts}_orig.jpg`;

  const { error: uploadErr } = await db.storage
    .from("photos")
    .upload(photoPath, strippedBytes, { contentType: "image/jpeg", upsert: false });
  if (uploadErr) {
    console.error("upload error:", uploadErr.message);
    return NextResponse.json({ error: "上傳失敗，請稍後再試" }, { status: 500 });
  }

  // ── 建立 sighting（含品質記錄欄）──────────────────────────────────────────
  const qm = embedData.quality_metrics;
  const { data: sighting, error: sightErr } = await db
    .from("sightings")
    .insert({
      user_id:            user.id,
      species:            topSpecies,
      photo_path:         photoPath,
      lat,
      lng,
      accuracy_m:         accuracyM,
      location_source:    locationSource,
      taken_at:           new Date().toISOString(),
      status:             "draft",
      quality_confidence: qm?.confidence   ?? null,
      quality_box_min_px: qm?.box_min_px   ?? null,
      quality_blur:       qm?.blur_score   ?? null,
      obs_sex:            obsSex,
      obs_ear_notch:      obsEarNotch,
      obs_coat_color:     obsCoatColor,
    })
    .select("id")
    .single();
  if (sightErr) {
    console.error("sighting insert error:", sightErr.message);
    return NextResponse.json({ error: "儲存失敗，請稍後再試" }, { status: 500 });
  }

  // ── 存裁切圖 ──────────────────────────────────────────────────────────────
  if (embedData.crop_b64) {
    const cropPath = `sightings/${user.id}/${ts}_crop.jpg`;
    const cropBytes = Buffer.from(embedData.crop_b64, "base64");
    await db.storage.from("photos").upload(cropPath, cropBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });
    await db.from("sightings").update({ crop_path: cropPath }).eq("id", sighting.id);
  }

  // ── 存向量（embeddings 表，向下相容）──────────────────────────────────────
  const embeddingPg = `[${embedData.embedding.join(",")}]`;
  await db.from("embeddings").insert({
    sighting_id:   sighting.id,
    model_version: embedData.embedding_version,
    embedding:     embeddingPg,
  });

  // ── 比對候選（find_candidates_v2，Haversine 距離）────────────────────────
  const { data: candidates } = await db.rpc("find_candidates_v2", {
    p_sighting_id:       sighting.id,
    p_species:           topSpecies,
    p_embedding:         embeddingPg,
    p_embedding_version: embedData.embedding_version,
    p_lat:               lat,
    p_lng:               lng,
    p_nearby_m:          NEARBY_M[topSpecies],
  });

  if (candidates?.length) {
    await db.from("match_candidates").insert(
      (candidates as { animal_id: string; similarity: number; nearby: boolean }[]).map((c, i) => ({
        sighting_id: sighting.id,
        animal_id:   c.animal_id,
        rank:        i + 1,
        similarity:  c.similarity,
        nearby:      c.nearby,
      }))
    );
  }

  return NextResponse.json({
    sighting_id:     sighting.id,
    species:         topSpecies,
    candidate_count: candidates?.length ?? 0,
  });
}
