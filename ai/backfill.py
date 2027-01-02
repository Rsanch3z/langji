"""
backfill.py — 為所有已確認目擊重算 animal_embeddings
  - 下載原始照片 → /detect → /embed → INSERT animal_embeddings
  - 已是新 embedding_version 的就跳過（可重複執行）
  - 品質未過的記錄 skip 並印出（不算錯誤）

使用方式：
  SUPABASE_URL=... SUPABASE_SERVICE_KEY=... \\
  AI_SERVICE_URL=http://localhost:8000 AI_SERVICE_KEY=dev-key-change-in-prod \\
  python backfill.py [--dry-run]
"""
import argparse
import os
import sys
import requests

# 需要 supabase-py：pip install supabase
try:
    from supabase import create_client
except ImportError:
    print("ERROR: pip install supabase")
    sys.exit(1)

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_KEY"]
AI_URL       = os.environ.get("AI_SERVICE_URL", "http://localhost:8000")
AI_KEY       = os.environ.get("AI_SERVICE_KEY", "dev-key-change-in-prod")

HEADERS = {"x-api-key": AI_KEY}
EMBED_VERSION_TARGET = os.environ.get("EMBEDDING_VERSION", "vertex-multimodal-512-v1")


def main(dry_run: bool):
    db = create_client(SUPABASE_URL, SUPABASE_KEY)

    # 取得所有已確認、有 animal_id 的目擊
    rows = (
        db.table("sightings")
        .select("id, animal_id, lat, lng, photo_path, species")
        .eq("status", "confirmed")
        .not_.is_("animal_id", "null")
        .execute()
        .data
    )
    print(f"Confirmed sightings: {len(rows)}")

    # 取得已有 embedding 的 sighting_id（此版本）
    existing = {
        r["sighting_id"]
        for r in db.table("animal_embeddings")
        .select("sighting_id")
        .eq("embedding_version", EMBED_VERSION_TARGET)
        .execute()
        .data
    }
    print(f"Already embedded ({EMBED_VERSION_TARGET}): {len(existing)}")

    todo = [r for r in rows if r["id"] not in existing]
    print(f"To backfill: {len(todo)}\n")

    skipped = 0
    done    = 0
    errors  = 0

    for i, row in enumerate(todo):
        sid    = row["id"]
        animal = row["animal_id"]
        lat    = row["lat"]
        lng    = row["lng"]
        path   = row["photo_path"]

        # 下載原始照片
        try:
            url_resp = db.storage.from_("photos").create_signed_url(path, 120)
            signed_url = (url_resp.get("signedURL") or url_resp.get("signedUrl") or "")
        except Exception as e:
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — 照片不存在（{path}），跳過")
            skipped += 1
            continue
        if not signed_url:
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — 無法取得照片 URL，跳過")
            errors += 1
            continue

        photo_resp = requests.get(signed_url, timeout=30)
        if not photo_resp.ok:
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — 下載失敗 {photo_resp.status_code}，跳過")
            errors += 1
            continue

        photo_bytes = photo_resp.content

        # 偵測（取得框座標）
        det_resp = requests.post(
            f"{AI_URL}/detect",
            headers=HEADERS,
            files={"file": ("photo.jpg", photo_bytes, "image/jpeg")},
            timeout=30,
        )
        if not det_resp.ok:
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — /detect 失敗，跳過")
            errors += 1
            continue

        detections = det_resp.json().get("detections", [])
        if not detections:
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — 無偵測結果，跳過")
            skipped += 1
            continue

        box = detections[0]["box"]
        confidence = detections[0]["confidence"]

        # 算新向量（含品質檢查）
        emb_resp = requests.post(
            f"{AI_URL}/embed",
            headers=HEADERS,
            files={"file": ("photo.jpg", photo_bytes, "image/jpeg")},
            data={
                "x1": box["x1"], "y1": box["y1"],
                "x2": box["x2"], "y2": box["y2"],
                "confidence": confidence,
            },
            timeout=60,
        )
        if not emb_resp.ok:
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — /embed 失敗 HTTP {emb_resp.status_code}: {emb_resp.text[:200]}")
            errors += 1
            continue

        emb_data = emb_resp.json()
        if emb_data.get("quality_failed"):
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — 品質未過（{emb_data.get('reason')}），跳過")
            skipped += 1
            continue

        embedding_pg = "[" + ",".join(str(v) for v in emb_data["embedding"]) + "]"
        qm = emb_data.get("quality_metrics", {})

        if dry_run:
            print(f"  [{i+1}/{len(todo)}] {sid[:8]} — DRY RUN OK (quality_score={qm.get('quality_score', '?'):.3f})")
            done += 1
            continue

        db.table("animal_embeddings").insert({
            "animal_id":        animal,
            "sighting_id":      sid,
            "embedding":        embedding_pg,
            "embedding_version": EMBED_VERSION_TARGET,
            "quality_score":    qm.get("quality_score", 0.0) or 0.0,
        }).execute()

        done += 1
        if done % 20 == 0:
            print(f"  進度：{done}/{len(todo)}…")

    print(f"\n完成 {done}，品質跳過 {skipped}，錯誤 {errors}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    main(args.dry_run)
