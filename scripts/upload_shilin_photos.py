#!/usr/bin/env python3
"""Upload demo photos for 士林官邸 slots (migration 00011)."""

import io
from pathlib import Path
import requests
from PIL import Image

SCRIPT_DIR = Path(__file__).parent
ENV_FILE = SCRIPT_DIR.parent / "web" / ".env.local"

def load_env(path):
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
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"}

def cat_url():
    return "https://cataas.com/cat"

def dog_url():
    r = requests.get("https://dog.ceo/api/breeds/image/random", timeout=10)
    return r.json()["message"]

SOURCES = [
    ("demo/cat_sl1.jpg", "demo/cat_sl1_crop.jpg", "cat"),
    ("demo/cat_sl2.jpg", "demo/cat_sl2_crop.jpg", "cat"),
    ("demo/dog_sl1.jpg", "demo/dog_sl1_crop.jpg", "dog"),
]

def make_orig(raw):
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    img.thumbnail((800, 800), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85)
    return buf.getvalue()

def make_crop(raw):
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    w, h = img.size
    side = min(w, h)
    img = img.crop(((w-side)//2, (h-side)//2, (w+side)//2, (h+side)//2))
    img = img.resize((224, 224), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85)
    return buf.getvalue()

def upload(path, data):
    r = requests.post(
        f"{SUPABASE_URL}/storage/v1/object/{BUCKET}/{path}",
        headers={"Authorization": f"Bearer {SERVICE_KEY}", "Content-Type": "image/jpeg", "x-upsert": "true"},
        data=data, timeout=30,
    )
    return r.status_code in (200, 201)

for orig_path, crop_path, species in SOURCES:
    url = cat_url() if species == "cat" else dog_url()
    print(f"Downloading {url}…")
    r = requests.get(url, headers=UA, timeout=30, allow_redirects=True)
    raw = r.content
    ok1 = upload(orig_path, make_orig(raw))
    ok2 = upload(crop_path, make_crop(raw))
    print(f"  {'✓' if ok1 and ok2 else '✗'}  {orig_path}")

print("Done!")
