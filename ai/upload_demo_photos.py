"""
upload_demo_photos.py — 從免費圖庫下載流浪貓狗照片並上傳到 Supabase storage
  - 貓：cataas.com（CC0）
  - 狗：dog.ceo（CC0）
  - 可重複執行，已存在的 path 跳過

使用方式：
  SUPABASE_URL=... SUPABASE_SERVICE_KEY=... python upload_demo_photos.py
"""
import os
import sys
import time
import requests

try:
    from supabase import create_client
except ImportError:
    print("ERROR: pip install supabase")
    sys.exit(1)

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_KEY"]

# 完整的 51 個 demo 照片路徑（從 backfill dry-run 整理）
CAT_PATHS = [
    "demo/cat1_orig.jpg",
    "demo/cat2_orig.jpg",
    "demo/cat3_orig.jpg",
    "demo/cat4_orig.jpg",
    "demo/cat5_orig.jpg",
    "demo/cat6_orig.jpg",
    "demo/cat7_orig.jpg",
    "demo/cat8_orig.jpg",
    "demo/cat8b_orig.jpg",
    "demo/cat8c_orig.jpg",
    "demo/cat9_orig.jpg",
    "demo/cat9b_orig.jpg",
    "demo/cat10_orig.jpg",
    "demo/cat11_orig.jpg",
    "demo/cat12_orig.jpg",
    "demo/cat12b_orig.jpg",
    "demo/cat13_orig.jpg",
    "demo/cat14_orig.jpg",
    "demo/cat_ntpc1.jpg",
    "demo/cat_ntpc2.jpg",
    "demo/cat_ntpc3.jpg",
    "demo/cat_tc1.jpg",
    "demo/cat_tc2.jpg",
    "demo/cat_tc3.jpg",
    "demo/cat_tn1.jpg",
    "demo/cat_tn2.jpg",
    "demo/cat_tn3.jpg",
    "demo/cat_kh1.jpg",
    "demo/cat_kh2.jpg",
    "demo/cat_kh3.jpg",
    "demo/cat_hc1.jpg",
    "demo/cat_hc2.jpg",
    "demo/cat_hl1.jpg",
    "demo/cat_hl2.jpg",
    "demo/cat_tt1.jpg",
    "demo/cat_tt2.jpg",
]

DOG_PATHS = [
    "demo/dog1_orig.jpg",
    "demo/dog2_orig.jpg",
    "demo/dog3_orig.jpg",
    "demo/dog4_orig.jpg",
    "demo/dog4b_orig.jpg",
    "demo/dog5_orig.jpg",
    "demo/dog6_orig.jpg",
    "demo/dog6b_orig.jpg",
    "demo/dog_ntpc1.jpg",
    "demo/dog_tc1.jpg",
    "demo/dog_tn1.jpg",
    "demo/dog_kh1.jpg",
    "demo/dog_hc1.jpg",
    "demo/dog_hl1.jpg",
    "demo/dog_tt1.jpg",
]


def get_existing_paths(db):
    try:
        items = db.storage.from_("photos").list("demo")
        return {f"demo/{item['name']}" for item in items}
    except Exception:
        return set()


def download_cat():
    resp = requests.get("https://cataas.com/cat", timeout=30)
    resp.raise_for_status()
    return resp.content


def download_dog():
    info = requests.get("https://dog.ceo/api/breeds/image/random", timeout=15).json()
    img_url = info["message"]
    resp = requests.get(img_url, timeout=30)
    resp.raise_for_status()
    return resp.content


def upload(db, path, data):
    db.storage.from_("photos").upload(
        path,
        data,
        {"content-type": "image/jpeg", "upsert": "false"},
    )


def main():
    db = create_client(SUPABASE_URL, SUPABASE_KEY)

    print("取得已存在的 demo 照片…")
    existing = get_existing_paths(db)
    print(f"已存在：{len(existing)} 張\n")

    todo_cats = [p for p in CAT_PATHS if p not in existing]
    todo_dogs = [p for p in DOG_PATHS if p not in existing]
    print(f"待上傳：貓 {len(todo_cats)} 張，狗 {len(todo_dogs)} 張\n")

    done = 0
    errors = 0
    total = len(todo_cats) + len(todo_dogs)

    for i, path in enumerate(todo_cats):
        try:
            data = download_cat()
            upload(db, path, data)
            done += 1
            print(f"  [{i+1}/{total}] ✓ {path} ({len(data)//1024} KB)")
        except Exception as e:
            print(f"  [{i+1}/{total}] ✗ {path} — {e}")
            errors += 1
        time.sleep(0.3)  # 避免打爆免費 API

    for j, path in enumerate(todo_dogs):
        idx = len(todo_cats) + j + 1
        try:
            data = download_dog()
            upload(db, path, data)
            done += 1
            print(f"  [{idx}/{total}] ✓ {path} ({len(data)//1024} KB)")
        except Exception as e:
            print(f"  [{idx}/{total}] ✗ {path} — {e}")
            errors += 1
        time.sleep(0.3)

    print(f"\n完成 {done}，錯誤 {errors}")


if __name__ == "__main__":
    main()
