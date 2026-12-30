"""
辨識改善 v1 回測（TASK §6）

比較五種組合在 Sibetan 資料集（223 隻狗，CC BY 4.0）的 top-1/top-5 準確率：
  A: CLIP ViT-B/32，整圖拉伸，無翻轉，1 張 DB 照，MAX
  B: CLIP ViT-B/32，正方形補邊，無翻轉，1 張 DB 照，MAX
  C: pet-large，正方形補邊，翻轉增強，1 張 DB 照，MAX
  D: pet-large，正方形補邊，翻轉增強，3 張 DB 照，MAX
  E: pet-large，正方形補邊，翻轉增強，3 張 DB 照，top3_mean

切分方式：每隻動物隨機取 3 張當 DB，其餘當查詢；固定種子，跑 5 次取平均。

限制（寫在報告）：
  - Sibetan 無性別/毛色/剪耳/地點資料，步驟 5 表單降分無法回測
  - Sibetan 是巴里島街犬，不完全代表台灣流浪動物場景
  - 回測不含地點優先邏輯（比實際更嚴格）

用法：
  python backtest/run.py [--data-root ai/eval/data] [--seeds 5]
                         [--out docs/backtest/report-v1.md]
"""

import argparse
import sys
import time
from datetime import date
from pathlib import Path
from typing import NamedTuple

import numpy as np
import onnxruntime as ort
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent  # ai/

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD  = np.array([0.229, 0.224, 0.225], dtype=np.float32)
IMG_SIZE = 224

ONNX_CACHE = Path.home() / ".cache" / "langji" / "pet_recognition_large.onnx"
ONNX_URL   = "https://huggingface.co/open-noodle/pet-recognition-large/resolve/main/recognition/model.onnx"

QUALITY_TOO_BLURRY  = 60.0   # Laplacian 變異數門檻
QUALITY_TOO_SMALL   = 96     # 框短邊 px 門檻

DEFAULT_SEEDS = [42, 1, 7, 100, 999]
DB_SIZE   = 3   # 每隻動物作為 DB 的照片數量


class Animal(NamedTuple):
    animal_id: str
    all_paths: list[str]  # 全部照片，按路徑排序


# ── 資料集 ────────────────────────────────────────────────────────────────────

def load_sibetan(data_root: Path) -> list[Animal]:
    sibetan_dir = data_root / "sibetan"
    if not sibetan_dir.exists():
        print(f"ERROR: {sibetan_dir} 不存在，請先執行 python eval/download_datasets.py")
        sys.exit(1)
    animals = []
    for d in sorted(sibetan_dir.iterdir()):
        if not d.is_dir():
            continue
        imgs = sorted(str(p) for p in d.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"})
        if len(imgs) < DB_SIZE + 1:
            continue
        animals.append(Animal(animal_id=d.name, all_paths=imgs))
    print(f"Sibetan: {len(animals)} animals (each >= {DB_SIZE+1} images)")
    return animals


def split_animals(animals: list[Animal], rng: np.random.Generator):
    """每隻動物隨機取 DB_SIZE 張為 DB，其餘為查詢。"""
    db: dict[str, list[str]] = {}
    queries: dict[str, list[str]] = {}
    for a in animals:
        idx = list(range(len(a.all_paths)))
        db_idx = sorted(rng.choice(idx, size=DB_SIZE, replace=False).tolist())
        q_idx  = [i for i in idx if i not in db_idx]
        db[a.animal_id]      = [a.all_paths[i] for i in db_idx]
        queries[a.animal_id] = [a.all_paths[i] for i in q_idx]
    return db, queries


# ── 圖像前處理 ────────────────────────────────────────────────────────────────

def pad_to_square(img: Image.Image) -> Image.Image:
    w, h = img.size
    if w == h:
        return img
    s = max(w, h)
    out = Image.new("RGB", (s, s), (0, 0, 0))
    out.paste(img, ((s - w) // 2, (s - h) // 2))
    return out


def laplacian_variance(img: Image.Image) -> float:
    gray = np.array(img.convert("L"), dtype=np.float64)
    lap = (gray[:-2, 1:-1] + gray[2:, 1:-1]
           + gray[1:-1, :-2] + gray[1:-1, 2:]
           - 4 * gray[1:-1, 1:-1])
    return float(lap.var())


def quality_pass(path: str) -> bool:
    """模擬品質門槛（無偵測模型，用整圖短邊和 Laplacian 近似）。"""
    img = Image.open(path).convert("RGB")
    w, h = img.size
    if min(w, h) < QUALITY_TOO_SMALL:
        return False
    thumb = img.resize((224, 224), Image.LANCZOS)
    return laplacian_variance(thumb) >= QUALITY_TOO_BLURRY


def to_tensor_stretch(path: str) -> np.ndarray:
    """原始做法：整圖直接拉伸成 224x224。"""
    img = Image.open(path).convert("RGB").resize((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
    arr = np.array(img, dtype=np.float32) / 255.0
    return ((arr - IMAGENET_MEAN) / IMAGENET_STD).transpose(2, 0, 1)[np.newaxis]


def to_tensor_square(path: str) -> np.ndarray:
    """正確做法：補邊成正方形再 resize。"""
    img = pad_to_square(Image.open(path).convert("RGB"))
    img = img.resize((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
    arr = np.array(img, dtype=np.float32) / 255.0
    return ((arr - IMAGENET_MEAN) / IMAGENET_STD).transpose(2, 0, 1)[np.newaxis]


def to_tensor_square_flipped(path: str) -> np.ndarray:
    img = pad_to_square(Image.open(path).convert("RGB"))
    img = img.resize((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
    img = img.transpose(Image.FLIP_LEFT_RIGHT)
    arr = np.array(img, dtype=np.float32) / 255.0
    return ((arr - IMAGENET_MEAN) / IMAGENET_STD).transpose(2, 0, 1)[np.newaxis]


# ── 模型 ──────────────────────────────────────────────────────────────────────

def load_clip():
    from transformers import CLIPModel, CLIPProcessor
    print("Loading CLIP ViT-B/32…")
    model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
    processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
    model.eval()
    return model, processor


def embed_clip(path: str, model, processor, square: bool = False) -> np.ndarray:
    import torch
    img = Image.open(path).convert("RGB")
    if square:
        img = pad_to_square(img)
    inputs = processor(images=img, return_tensors="pt")
    with torch.no_grad():
        vec = model.get_image_features(**inputs).squeeze(0).numpy().astype(np.float32)
    norm = np.linalg.norm(vec)
    return vec / (norm + 1e-8)


def load_pet_onnx() -> ort.InferenceSession:
    if not ONNX_CACHE.exists():
        import urllib.request
        ONNX_CACHE.parent.mkdir(parents=True, exist_ok=True)
        print(f"Downloading pet-large ONNX model…")
        urllib.request.urlretrieve(ONNX_URL, ONNX_CACHE)
    print(f"Loading pet-large ONNX ({ONNX_CACHE})…")
    return ort.InferenceSession(str(ONNX_CACHE), providers=["CoreMLExecutionProvider", "CPUExecutionProvider"])


def embed_onnx_stretch(path: str, session: ort.InferenceSession) -> np.ndarray:
    t = to_tensor_stretch(path)
    vec = session.run(["embedding"], {"input": t})[0][0].astype(np.float64)
    n = np.linalg.norm(vec)
    return vec / (n + 1e-8)


def embed_onnx_square(path: str, session: ort.InferenceSession) -> np.ndarray:
    t = to_tensor_square(path)
    vec = session.run(["embedding"], {"input": t})[0][0].astype(np.float64)
    n = np.linalg.norm(vec)
    return vec / (n + 1e-8)


def embed_onnx_flip(path: str, session: ort.InferenceSession) -> np.ndarray:
    t1 = to_tensor_square(path)
    t2 = to_tensor_square_flipped(path)
    v1 = session.run(["embedding"], {"input": t1})[0][0].astype(np.float64)
    v2 = session.run(["embedding"], {"input": t2})[0][0].astype(np.float64)
    combined = (v1 + v2) / 2.0
    n = np.linalg.norm(combined)
    return combined / (n + 1e-8)


# ── 比對 ──────────────────────────────────────────────────────────────────────

def aggregate(sims: list[float], mode: str) -> float:
    if not sims:
        return 0.0
    if mode == "max":
        return max(sims)
    # top3_mean
    top3 = sorted(sims, reverse=True)[:3]
    return sum(top3) / len(top3)


def run_combo(
    name: str,
    db: dict[str, list[str]],
    queries: dict[str, list[str]],
    embed_fn,
    n_db_photos: int,
    agg_mode: str,
) -> dict:
    animal_ids = list(db.keys())

    # 嵌入 DB（依 n_db_photos 限制）
    db_vecs: dict[str, list[np.ndarray]] = {}
    t0 = time.perf_counter()
    for aid in animal_ids:
        db_vecs[aid] = [embed_fn(p) for p in db[aid][:n_db_photos]]
    db_time = time.perf_counter() - t0
    db_count = sum(len(v) for v in db_vecs.values())

    # 查詢
    top1_hits = top5_hits = total = 0
    query_times: list[float] = []
    for aid in animal_ids:
        for qpath in queries[aid]:
            qt0 = time.perf_counter()
            qvec = embed_fn(qpath)
            query_times.append(time.perf_counter() - qt0)
            # 計算每隻動物的彙整相似度
            scores: dict[str, float] = {}
            for a2 in animal_ids:
                sims = [float(qvec @ v) for v in db_vecs[a2]]
                scores[a2] = aggregate(sims, agg_mode)
            ranked = sorted(scores, key=lambda x: -scores[x])
            if ranked[0] == aid:
                top1_hits += 1
            if aid in ranked[:5]:
                top5_hits += 1
            total += 1

    avg_query_ms = 1000 * sum(query_times) / len(query_times) if query_times else 0
    return {
        "combo": name,
        "top1": round(top1_hits / total, 4) if total else 0,
        "top5": round(top5_hits / total, 4) if total else 0,
        "total_queries": total,
        "avg_query_ms": round(avg_query_ms, 1),
        "db_embed_total_s": round(db_time, 1),
        "db_vecs": db_count,
    }


# ── 品質門槛分析 ──────────────────────────────────────────────────────────────

def quality_rejection_rate(animals: list[Animal]) -> float:
    total = failed = 0
    for a in animals:
        for p in a.all_paths:
            total += 1
            if not quality_pass(p):
                failed += 1
    return failed / total if total else 0


# ── 主程式 ────────────────────────────────────────────────────────────────────

def run(data_root: Path, seeds: list[int]) -> dict:
    animals = load_sibetan(data_root)

    print("\nMeasuring quality rejection rate…")
    rejection_rate = quality_rejection_rate(animals)
    print(f"  Rejection rate: {rejection_rate:.1%}")

    print("\nLoading CLIP…")
    clip_model, clip_processor = load_clip()
    print("Loading pet-large ONNX…")
    onnx_session = load_pet_onnx()

    def embed_A(p):  return embed_clip(p, clip_model, clip_processor, square=False)
    def embed_B(p):  return embed_clip(p, clip_model, clip_processor, square=True)
    def embed_CDE(p): return embed_onnx_flip(p, onnx_session)

    combos_def = [
        # (name, embed_fn, n_db_photos, agg_mode)
        ("A_clip_stretch",   embed_A,   1, "max"),
        ("B_clip_square",    embed_B,   1, "max"),
        ("C_pet_flip_1",     embed_CDE, 1, "max"),
        ("D_pet_flip_3_max", embed_CDE, 3, "max"),
        ("E_pet_flip_3_top3",embed_CDE, 3, "top3_mean"),
    ]

    all_results: dict[str, list[dict]] = {c[0]: [] for c in combos_def}

    for seed in seeds:
        print(f"\n── Seed {seed} ────────────────────────────")
        rng = np.random.default_rng(seed)
        db, queries = split_animals(animals, rng)
        for cname, efn, n_db, agg in combos_def:
            print(f"  {cname}…", end=" ", flush=True)
            r = run_combo(cname, db, queries, efn, n_db, agg)
            all_results[cname].append(r)
            print(f"top1={r['top1']:.1%}  top5={r['top5']:.1%}  {r['avg_query_ms']:.0f}ms/query")

    # 平均
    summary: list[dict] = []
    for cname, runs in all_results.items():
        summary.append({
            "combo": cname,
            "top1_mean":  round(sum(r["top1"] for r in runs) / len(runs), 4),
            "top5_mean":  round(sum(r["top5"] for r in runs) / len(runs), 4),
            "avg_query_ms": round(sum(r["avg_query_ms"] for r in runs) / len(runs), 1),
            "total_queries": runs[0]["total_queries"],
        })

    return {
        "date": date.today().isoformat(),
        "dataset": "sibetan",
        "n_animals": len(animals),
        "n_seeds": len(seeds),
        "seeds": seeds,
        "quality_rejection_rate": round(rejection_rate, 4),
        "embed_model_pet": "open-noodle/pet-recognition-large",
        "embed_model_clip": "openai/clip-vit-base-patch32",
        "embedding_version": "pet-large-crop-flip-v1",
        "summary": summary,
    }


def write_report(results: dict, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    s = results["summary"]

    lines = [
        "# 辨識改善 v1 回測報告",
        "",
        f"**日期**：{results['date']}",
        f"**資料集**：{results['dataset']}（{results['n_animals']} 隻狗，CC BY 4.0）",
        f"**向量模型（B–E）**：{results['embed_model_pet']}",
        f"**向量模型（A）**：{results['embed_model_clip']}",
        f"**embedding_version**：{results['embedding_version']}",
        f"**隨機種子**：{results['seeds']}（{results['n_seeds']} 次平均）",
        "",
        "## 組合說明",
        "",
        "| 組合 | 模型 | 裁切方式 | 翻轉增強 | DB 張數 | 彙整 |",
        "|------|------|---------|---------|--------|------|",
        "| A | CLIP ViT-B/32 | 整圖拉伸 | 否 | 1 | max |",
        "| B | CLIP ViT-B/32 | 補邊正方形 | 否 | 1 | max |",
        "| C | pet-large | 補邊正方形 | 是 | 1 | max |",
        "| D | pet-large | 補邊正方形 | 是 | 3 | max |",
        "| E | pet-large | 補邊正方形 | 是 | 3 | top3_mean |",
        "",
        "## 準確率",
        "",
        "| 組合 | top-1 | top-5 | 平均查詢時間 |",
        "|------|-------|-------|------------|",
    ]
    for r in s:
        label = r["combo"].split("_")[0]
        lines.append(
            f"| {label} | {r['top1_mean']:.1%} | {r['top5_mean']:.1%} | {r['avg_query_ms']:.0f} ms |"
        )

    # Recommendation
    best = max(s, key=lambda x: (x["top1_mean"], x["top5_mean"]))
    best_label = best["combo"].split("_")[0]

    lines += [
        "",
        "## 品質門槛",
        "",
        f"- 品質擋下比例（Sibetan）：**{results['quality_rejection_rate']:.1%}**",
        "- 注意：Sibetan 是已裁切的動物照片，實際上傳場景（遠距/模糊）擋下比例會更高",
        "",
        "## 建議",
        "",
    ]
    if best_label in ("D", "E"):
        d_top1 = next(r["top1_mean"] for r in s if r["combo"].startswith("D"))
        e_top1 = next(r["top1_mean"] for r in s if r["combo"].startswith("E"))
        if d_top1 >= e_top1:
            lines.append("建議預設使用 **max**（組合 D），因為在 Sibetan 上 top-1 準確率不低於 top3_mean，且邏輯更簡單。")
        else:
            lines.append("建議預設使用 **top3_mean**（組合 E），因為在 Sibetan 上 top-1 準確率高於 max。")
    else:
        lines.append(f"最佳組合為 **{best_label}**，建議採用。")

    lines += [
        "",
        "## 限制",
        "",
        "- Sibetan 資料集無性別、毛色、剪耳欄位，步驟 5 表單降分**無法**用本資料集回測",
        "- Sibetan 為巴里島街犬，不完全代表台灣流浪動物場景，數字僅供參考",
        "- 回測**不含地點優先邏輯**（所有動物視為同地點競爭），實際系統因地點篩選 top-5 準確率應更高",
        "- 所有門檻值（confidence < 0.5、box_min < 96px、blur < 60）為暫定值，需用真實資料校正",
    ]

    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\n報告已寫入：{out_path}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-root", type=Path, default=ROOT_DIR / "eval" / "data")
    parser.add_argument("--seeds", type=int, default=5)
    parser.add_argument("--out", type=Path,
                        default=ROOT_DIR.parent / "docs" / "backtest" / "report-v1.md")
    args = parser.parse_args()

    seeds = DEFAULT_SEEDS[:args.seeds]
    results = run(args.data_root, seeds)
    write_report(results, args.out)

    print("\n── 摘要 ────────────────────────────────────────")
    for r in results["summary"]:
        print(f"  {r['combo']:22s}  top1={r['top1_mean']:.1%}  top5={r['top5_mean']:.1%}")


if __name__ == "__main__":
    main()
