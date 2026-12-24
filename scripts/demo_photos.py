#!/usr/bin/env python3
"""
Demo photo seeder for 浪跡 (langji).

Downloads CC0 cat/dog photos from Wikimedia Commons, resizes them,
and uploads to Supabase Storage at the paths expected by demo migrations.

Note: Location data lives in sightings.lat/lng columns — photos don't
need Taiwan GPS EXIF. Any CC0 cat/dog photo works for any Taiwan location.

Usage:
  pip install requests Pillow
  python scripts/demo_photos.py

Reads credentials from web/.env.local
"""

import io
import os
import sys
import time
import random
from pathlib import Path

try:
    import requests
except ImportError:
    sys.exit("Missing: pip install requests")

try:
    from PIL import Image
except ImportError:
    sys.exit("Missing: pip install Pillow")


# ── Load env ──────────────────────────────────────────────────────────────────

SCRIPT_DIR = Path(__file__).parent
ENV_FILE = SCRIPT_DIR.parent / "web" / ".env.local"


def load_env(path: Path) -> dict:
    env = {}
    for line in path.read_text().splitlines():
        line = line.strip()
        if "=" in line and not line.startswith("#"):
            k, _, v = line.partition("=")
            env[k.strip()] = v.strip()
    return env


env = load_env(ENV_FILE)
SUPABASE_URL = env["NEXT_PUBLIC_SUPABASE_URL"]
SERVICE_KEY = env["SUPABASE_SERVICE_ROLE_KEY"]
BUCKET = "photos"
HEADERS = {"User-Agent": "langji-demo-seeder/1.0 (github.com/langji)"}


# ── All demo photo slots ──────────────────────────────────────────────────────
# (orig_storage_path, crop_storage_path, species)

SLOTS: list[tuple[str, str, str]] = [
    # ── migration 00010: 台北市 ───────────────────────────────────────────────
    ("demo/cat1_orig.jpg",   "demo/cat1_crop.jpg",   "cat"),
    ("demo/cat2_orig.jpg",   "demo/cat2_crop.jpg",   "cat"),
    ("demo/cat3_orig.jpg",   "demo/cat3_crop.jpg",   "cat"),
    ("demo/cat4_orig.jpg",   "demo/cat4_crop.jpg",   "cat"),
    ("demo/cat5_orig.jpg",   "demo/cat5_crop.jpg",   "cat"),
    ("demo/cat6_orig.jpg",   "demo/cat6_crop.jpg",   "cat"),
    ("demo/cat7_orig.jpg",   "demo/cat7_crop.jpg",   "cat"),
    ("demo/dog1_orig.jpg",   "demo/dog1_crop.jpg",   "dog"),
    ("demo/dog2_orig.jpg",   "demo/dog2_crop.jpg",   "dog"),
    ("demo/dog3_orig.jpg",   "demo/dog3_crop.jpg",   "dog"),
    # ── migration 00006: 更多台北 ─────────────────────────────────────────────
    ("demo/cat8_orig.jpg",   "demo/cat8_crop.jpg",   "cat"),
    ("demo/cat8b_orig.jpg",  "demo/cat8b_crop.jpg",  "cat"),
    ("demo/cat8c_orig.jpg",  "demo/cat8c_crop.jpg",  "cat"),
    ("demo/cat9_orig.jpg",   "demo/cat9_crop.jpg",   "cat"),
    ("demo/cat9b_orig.jpg",  "demo/cat9b_crop.jpg",  "cat"),
    ("demo/cat10_orig.jpg",  "demo/cat10_crop.jpg",  "cat"),
    ("demo/cat11_orig.jpg",  "demo/cat11_crop.jpg",  "cat"),
    ("demo/cat12_orig.jpg",  "demo/cat12_crop.jpg",  "cat"),
    ("demo/cat12b_orig.jpg", "demo/cat12b_crop.jpg", "cat"),
    ("demo/cat13_orig.jpg",  "demo/cat13_crop.jpg",  "cat"),
    ("demo/cat14_orig.jpg",  "demo/cat14_crop.jpg",  "cat"),
    ("demo/dog4_orig.jpg",   "demo/dog4_crop.jpg",   "dog"),
    ("demo/dog4b_orig.jpg",  "demo/dog4b_crop.jpg",  "dog"),
    ("demo/dog5_orig.jpg",   "demo/dog5_crop.jpg",   "dog"),
    ("demo/dog6_orig.jpg",   "demo/dog6_crop.jpg",   "dog"),
    ("demo/dog6b_orig.jpg",  "demo/dog6b_crop.jpg",  "dog"),
    # ── migration 00007: 全台各城市（orig path 無 _orig 後綴）────────────────
    ("demo/cat_ntpc1.jpg",  "demo/cat_ntpc1_crop.jpg",  "cat"),
    ("demo/cat_ntpc2.jpg",  "demo/cat_ntpc2_crop.jpg",  "cat"),
    ("demo/cat_ntpc3.jpg",  "demo/cat_ntpc3_crop.jpg",  "cat"),
    ("demo/dog_ntpc1.jpg",  "demo/dog_ntpc1_crop.jpg",  "dog"),
    ("demo/cat_tc1.jpg",    "demo/cat_tc1_crop.jpg",    "cat"),
    ("demo/cat_tc2.jpg",    "demo/cat_tc2_crop.jpg",    "cat"),
    ("demo/cat_tc3.jpg",    "demo/cat_tc3_crop.jpg",    "cat"),
    ("demo/dog_tc1.jpg",    "demo/dog_tc1_crop.jpg",    "dog"),
    ("demo/cat_tn1.jpg",    "demo/cat_tn1_crop.jpg",    "cat"),
    ("demo/cat_tn2.jpg",    "demo/cat_tn2_crop.jpg",    "cat"),
    ("demo/cat_tn3.jpg",    "demo/cat_tn3_crop.jpg",    "cat"),
    ("demo/dog_tn1.jpg",    "demo/dog_tn1_crop.jpg",    "dog"),
    ("demo/cat_kh1.jpg",    "demo/cat_kh1_crop.jpg",    "cat"),
    ("demo/cat_kh2.jpg",    "demo/cat_kh2_crop.jpg",    "cat"),
    ("demo/cat_kh3.jpg",    "demo/cat_kh3_crop.jpg",    "cat"),
    ("demo/dog_kh1.jpg",    "demo/dog_kh1_crop.jpg",    "dog"),
    ("demo/cat_hc1.jpg",    "demo/cat_hc1_crop.jpg",    "cat"),
    ("demo/cat_hc2.jpg",    "demo/cat_hc2_crop.jpg",    "cat"),
    ("demo/dog_hc1.jpg",    "demo/dog_hc1_crop.jpg",    "dog"),
    ("demo/cat_hl1.jpg",    "demo/cat_hl1_crop.jpg",    "cat"),
    ("demo/cat_hl2.jpg",    "demo/cat_hl2_crop.jpg",    "cat"),
    ("demo/dog_hl1.jpg",    "demo/dog_hl1_crop.jpg",    "dog"),
    ("demo/cat_tt1.jpg",    "demo/cat_tt1_crop.jpg",    "cat"),
    ("demo/cat_tt2.jpg",    "demo/cat_tt2_crop.jpg",    "cat"),
    ("demo/dog_tt1.jpg",    "demo/dog_tt1_crop.jpg",    "dog"),
    # ── migration 00011: 士林官邸 ─────────────────────────────────────────────
    ("demo/cat_sl1.jpg",    "demo/cat_sl1_crop.jpg",    "cat"),
    ("demo/cat_sl2.jpg",    "demo/cat_sl2_crop.jpg",    "cat"),
    ("demo/dog_sl1.jpg",    "demo/dog_sl1_crop.jpg",    "dog"),
]


# ── Wikimedia Commons ─────────────────────────────────────────────────────────

COMMONS_API = "https://commons.wikimedia.org/w/api.php"


def _fetch_imageinfo(titles: list[str]) -> list[str]:
    urls = []
    for i in range(0, len(titles), 10):
        batch = titles[i : i + 10]
        r = requests.get(
            COMMONS_API,
            params={
                "action": "query",
                "titles": "|".join(batch),
                "prop": "imageinfo",
                "iiprop": "url|mime",
                "format": "json",
            },
            timeout=15,
            headers=HEADERS,
        )
        r.raise_for_status()
        for page in r.json()["query"]["pages"].values():
            info = (page.get("imageinfo") or [{}])[0]
            mime = info.get("mime", "")
            url = info.get("url", "")
            if mime in ("image/jpeg", "image/png") and url:
                urls.append(url)
        time.sleep(0.2)
    return urls


def search_commons(query: str, limit: int = 40) -> list[str]:
    r = requests.get(
        COMMONS_API,
        params={
            "action": "query",
            "list": "search",
            "srsearch": query,
            "srnamespace": "6",
            "srlimit": limit,
            "format": "json",
        },
        timeout=15,
        headers=HEADERS,
    )
    r.raise_for_status()
    titles = [item["title"] for item in r.json()["query"]["search"]]
    return _fetch_imageinfo(titles)


def collect_urls(species: str) -> list[str]:
    if species == "cat":
        queries = [
            "stray cat street",
            "cat domestic photo",
            "feral cat",
            "community cat",
        ]
    else:
        queries = [
            "stray dog street",
            "dog domestic photo",
            "street dog",
            "community dog",
        ]

    all_urls: list[str] = []
    for q in queries:
        print(f"  Searching: {q!r}…")
        try:
            urls = search_commons(q, 40)
            all_urls.extend(urls)
            print(f"    → {len(urls)} images")
        except Exception as e:
            print(f"    Search failed: {e}")
        time.sleep(0.5)

    # Deduplicate while preserving order
    seen: set[str] = set()
    unique: list[str] = []
    for u in all_urls:
        if u not in seen:
            seen.add(u)
            unique.append(u)
    random.shuffle(unique)
    return unique


# ── Image processing ──────────────────────────────────────────────────────────

def make_orig(raw: bytes) -> bytes:
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    img.thumbnail((800, 800), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85)
    return buf.getvalue()


def make_crop(raw: bytes) -> bytes:
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side))
    img = img.resize((224, 224), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85)
    return buf.getvalue()


# ── Supabase Storage ──────────────────────────────────────────────────────────

def upload_to_storage(path: str, data: bytes) -> bool:
    url = f"{SUPABASE_URL}/storage/v1/object/{BUCKET}/{path}"
    r = requests.post(
        url,
        headers={
            "Authorization": f"Bearer {SERVICE_KEY}",
            "Content-Type": "image/jpeg",
            "x-upsert": "true",
        },
        data=data,
        timeout=30,
    )
    if r.status_code in (200, 201):
        return True
    print(f"    Upload error ({r.status_code}): {r.text[:100]}")
    return False


# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    print("=== 浪跡 demo photo seeder ===\n")

    # Pre-fetch URL pools
    print("Collecting cat photo URLs…")
    cat_pool = collect_urls("cat")
    print(f"Cat pool: {len(cat_pool)} URLs\n")

    print("Collecting dog photo URLs…")
    dog_pool = collect_urls("dog")
    print(f"Dog pool: {len(dog_pool)} URLs\n")

    if not cat_pool:
        sys.exit("No cat photos found — check network connection")
    if not dog_pool:
        sys.exit("No dog photos found — check network connection")

    cat_idx = dog_idx = 0
    ok_count = fail_count = skip_count = 0

    print(f"Processing {len(SLOTS)} slots…\n")

    for orig_path, crop_path, species in SLOTS:
        pool = cat_pool if species == "cat" else dog_pool
        idx = cat_idx if species == "cat" else dog_idx

        # Try up to len(pool) URLs to find a downloadable image
        raw = None
        for attempt in range(len(pool)):
            url = pool[(idx + attempt) % len(pool)]
            try:
                r = requests.get(url, timeout=30, headers=HEADERS)
                r.raise_for_status()
                raw = r.content
                idx += attempt + 1
                break
            except Exception:
                continue
            finally:
                time.sleep(0.2)

        if species == "cat":
            cat_idx = idx % len(pool)
        else:
            dog_idx = idx % len(pool)

        if raw is None:
            print(f"  SKIP  {orig_path} (no downloadable image)")
            skip_count += 1
            continue

        try:
            orig_bytes = make_orig(raw)
            crop_bytes = make_crop(raw)
        except Exception as e:
            print(f"  ERROR {orig_path}: image processing failed: {e}")
            fail_count += 1
            continue

        ok1 = upload_to_storage(orig_path, orig_bytes)
        ok2 = upload_to_storage(crop_path, crop_bytes)

        if ok1 and ok2:
            print(f"  ✓  {orig_path} ({len(orig_bytes)//1024}KB) + crop ({len(crop_bytes)//1024}KB)")
            ok_count += 1
        else:
            print(f"  ✗  {orig_path} upload failed")
            fail_count += 1

    print(f"\n=== Done: {ok_count} ok / {fail_count} failed / {skip_count} skipped ===")


if __name__ == "__main__":
    main()
