"""
M1 回測腳本（SPEC 7.4）

用途：評估 open-noodle/pet-recognition-large 在台灣流浪動物場景的表現，
      並決定 T_high 門檻（調整組誤報率 ≤ 5%）。

資料集目錄結構（每個資料集一個資料夾，子資料夾名稱 = 動物 ID）：
  data/sibetan/<animal_id>/<img>.jpg          # 狗，CC BY 4.0
  data/cat_individual/<animal_id>/<img>.jpg   # 貓（主要模型訓練過，測試組分數標注可能偏高）
  data/hellostreetcat/<animal_id>/<img>.jpg   # 貓，替代考題

使用方式：
  python backtest.py --datasets sibetan cat_individual --data-root ./data
  python backtest.py --datasets sibetan --data-root ./data --seed 42

產出：
  eval/results.json      — 完整指標，前端和提案直接讀這個
  eval/roc_*.png         — ROC 曲線（貓/狗各一張）
"""

import argparse
import json
import os
import random
import sys
from pathlib import Path
from typing import NamedTuple

import urllib.request

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import onnxruntime as ort
from PIL import Image
from tqdm import tqdm

# ── 設定 ──────────────────────────────────────────────────────
MODEL_ID = "open-noodle/pet-recognition-large"
MODEL_VERSION = "pet-recognition-large-v1"
MODEL_URL = "https://huggingface.co/open-noodle/pet-recognition-large/resolve/main/recognition/model.onnx"
MODEL_CACHE = Path.home() / ".cache" / "langji" / "pet_recognition_large.onnx"
IMG_SIZE = 224
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD  = np.array([0.229, 0.224, 0.225], dtype=np.float32)

# 回測比例
ADJUST_RATIO = 0.5     # 動物總數中調整組比例
STRANGER_RATIO = 0.2   # 每組中「陌生動物」比例（不放進 DB）
QUERY_RATIO = 0.5      # 每隻已知動物的照片中，作為考題的比例（時序後半）
T_HIGH_FPR_TARGET = 0.05  # 調整組目標誤報率

DATASET_SPECIES: dict[str, str] = {
    "sibetan": "dog",
    "mpdd": "dog",
    "cat_individual": "cat",
    "hellostreetcat": "cat",
}


class Animal(NamedTuple):
    animal_id: str
    species: str
    db_paths: list[str]    # 已知照片（前半）
    query_paths: list[str] # 考題照片（後半）


# ── 模型 ──────────────────────────────────────────────────────
def load_model() -> ort.InferenceSession:
    if not MODEL_CACHE.exists():
        MODEL_CACHE.parent.mkdir(parents=True, exist_ok=True)
        print(f"Downloading ONNX model from HuggingFace…")
        def _progress(count, block, total):
            pct = int(count * block * 100 / total) if total > 0 else 0
            print(f"\r  {min(pct, 100)}%", end="", flush=True)
        urllib.request.urlretrieve(MODEL_URL, MODEL_CACHE, _progress)
        print()
    print(f"Loading {MODEL_ID} (ONNX)…")
    providers = ["CoreMLExecutionProvider", "CPUExecutionProvider"]
    session = ort.InferenceSession(str(MODEL_CACHE), providers=providers)
    print(f"  Input:  {session.get_inputs()[0].name} {session.get_inputs()[0].shape}")
    print(f"  Output: {session.get_outputs()[0].name} {session.get_outputs()[0].shape}")
    return session


def embed_image(path: str, session: ort.InferenceSession) -> np.ndarray:
    img = Image.open(path).convert("RGB").resize((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
    arr = np.array(img, dtype=np.float32) / 255.0          # [H,W,3]
    arr = (arr - IMAGENET_MEAN) / IMAGENET_STD              # ImageNet norm
    arr = arr.transpose(2, 0, 1)[np.newaxis]                # [1,3,H,W]
    vec = session.run(["embedding"], {"input": arr})[0][0]  # [512], already L2-normed
    return vec.astype(np.float64)


# ── 資料載入 ──────────────────────────────────────────────────
def load_dataset(dataset_name: str, data_root: Path) -> list[Animal]:
    species = DATASET_SPECIES.get(dataset_name, "unknown")
    dataset_dir = data_root / dataset_name
    if not dataset_dir.exists():
        print(f"  [skip] {dataset_name}: directory {dataset_dir} not found")
        return []

    animals = []
    for animal_dir in sorted(dataset_dir.iterdir()):
        if not animal_dir.is_dir():
            continue
        imgs = sorted(
            str(p) for p in animal_dir.iterdir()
            if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
        )
        if len(imgs) < 2:
            continue

        # 時序分割：前半 = DB，後半 = 考題
        split = max(1, int(len(imgs) * (1 - QUERY_RATIO)))
        animals.append(Animal(
            animal_id=animal_dir.name,
            species=species,
            db_paths=imgs[:split],
            query_paths=imgs[split:],
        ))

    print(f"  {dataset_name}: {len(animals)} animals, species={species}")
    return animals


# ── 回測邏輯 ──────────────────────────────────────────────────
def run_split(animals: list[Animal], session: ort.InferenceSession, split_name: str):
    """
    對一個分割（調整組 or 測試組）執行回測，回傳指標 dict。
    """
    # 分出陌生動物
    n_stranger = max(1, int(len(animals) * STRANGER_RATIO))
    strangers = animals[:n_stranger]
    known = animals[n_stranger:]

    if not known:
        return None

    print(f"\n  [{split_name}] {len(known)} known animals, {len(strangers)} strangers")

    # 嵌入所有已知動物的 DB 照片（每張個別存，查詢時取最高值，SPEC 7.3）
    db_vecs: dict[str, list[np.ndarray]] = {}
    for animal in tqdm(known, desc="  Embedding DB"):
        db_vecs[animal.animal_id] = [embed_image(p, session) for p in animal.db_paths]

    db_ids = list(db_vecs.keys())

    # 考題：已知動物的後半照片 → positive queries
    top1_hits, top5_hits, total_queries = 0, 0, 0
    pos_scores: list[float] = []  # 正確動物的最高相似度（for T_high）

    for animal in tqdm(known, desc="  Querying known"):
        for qpath in animal.query_paths:
            qvec = embed_image(qpath, session)
            # 每隻動物的相似度 = 其 DB 向量中的最高值（SPEC 7.3）
            sims = np.array([
                max(float(qvec @ v) for v in db_vecs[aid])
                for aid in db_ids
            ])
            ranked = np.argsort(-sims)
            top1_animal = db_ids[ranked[0]]
            top5_animals = [db_ids[i] for i in ranked[:5]]
            if top1_animal == animal.animal_id:
                top1_hits += 1
            if animal.animal_id in top5_animals:
                top5_hits += 1
            total_queries += 1
            correct_idx = db_ids.index(animal.animal_id)
            pos_scores.append(float(sims[correct_idx]))

    # 陌生動物：所有照片都是 negative queries（不應匹配任何已知動物）
    neg_scores: list[float] = []
    for animal in tqdm(strangers, desc="  Querying strangers"):
        all_imgs = animal.db_paths + animal.query_paths
        for qpath in all_imgs:
            qvec = embed_image(qpath, session)
            sims = np.array([
                max(float(qvec @ v) for v in db_vecs[aid])
                for aid in db_ids
            ])
            neg_scores.append(float(sims.max()))  # 最高誤報分

    # T_high：讓陌生動物誤報率 ≤ T_HIGH_FPR_TARGET 的最低門檻
    if neg_scores:
        neg_arr = np.array(neg_scores)
        t_high = float(np.quantile(neg_arr, 1 - T_HIGH_FPR_TARGET))
    else:
        t_high = 0.9  # 沒有陌生動物時的預設值

    # 達到 T_high 的 positive 比例
    pos_arr = np.array(pos_scores) if pos_scores else np.array([])
    t_high_pos_rate = float((pos_arr >= t_high).mean()) if len(pos_arr) > 0 else 0.0

    # 陌生動物被誤認的比例（超過 T_high）
    stranger_fp_rate = float((neg_arr >= t_high).mean()) if neg_scores else 0.0

    return {
        "split": split_name,
        "n_known_animals": len(known),
        "n_stranger_animals": len(strangers),
        "n_queries": total_queries,
        "top1_accuracy": round(top1_hits / total_queries, 4) if total_queries else 0,
        "top5_accuracy": round(top5_hits / total_queries, 4) if total_queries else 0,
        "t_high": round(t_high, 4),
        "t_high_pos_rate": round(t_high_pos_rate, 4),
        "stranger_fp_rate": round(stranger_fp_rate, 4),
        "_pos_scores": pos_scores,
        "_neg_scores": neg_scores,
    }


def plot_roc(pos_scores, neg_scores, species: str, out_path: str, t_high: float):
    scores = np.array(pos_scores + neg_scores)
    labels = np.array([1] * len(pos_scores) + [0] * len(neg_scores))
    thresholds = np.linspace(scores.min(), scores.max(), 500)
    tprs, fprs = [], []
    for t in thresholds:
        preds = (scores >= t).astype(int)
        tp = ((preds == 1) & (labels == 1)).sum()
        fp = ((preds == 1) & (labels == 0)).sum()
        fn = ((preds == 0) & (labels == 1)).sum()
        tn = ((preds == 0) & (labels == 0)).sum()
        tprs.append(tp / (tp + fn + 1e-8))
        fprs.append(fp / (fp + tn + 1e-8))

    fig, ax = plt.subplots(figsize=(6, 5))
    ax.plot(fprs, tprs, lw=2, label="ROC")
    ax.axvline(x=T_HIGH_FPR_TARGET, color="red", linestyle="--", label=f"FPR={T_HIGH_FPR_TARGET}")
    ax.set_xlabel("False Positive Rate")
    ax.set_ylabel("True Positive Rate")
    ax.set_title(f"ROC — {species} ({MODEL_VERSION})")
    ax.legend()
    ax.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(out_path, dpi=120)
    plt.close(fig)
    print(f"  Saved ROC → {out_path}")


# ── 主程式 ────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(description="浪跡 M1 回測")
    parser.add_argument(
        "--datasets", nargs="+",
        default=["sibetan", "cat_individual"],
        choices=list(DATASET_SPECIES.keys()),
        help="要測試的資料集",
    )
    parser.add_argument("--data-root", type=Path, default=Path("data"),
                        help="資料集根目錄")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).parent,
                        help="結果輸出目錄（預設 ai/eval/）")
    args = parser.parse_args()

    random.seed(args.seed)
    np.random.seed(args.seed)

    args.out_dir.mkdir(parents=True, exist_ok=True)

    # 載入資料
    print("Loading datasets…")
    all_animals: dict[str, list[Animal]] = {}
    for ds in args.datasets:
        animals = load_dataset(ds, args.data_root)
        if animals:
            sp = DATASET_SPECIES[ds]
            all_animals.setdefault(sp, []).extend(animals)

    if not all_animals:
        print("No datasets found. Create data/<dataset>/<animal_id>/<images>.")
        sys.exit(1)

    session = load_model()

    results: dict = {
        "model_version": MODEL_VERSION,
        "model_id": MODEL_ID,
        "embed_dim": 512,
        "t_high_fpr_target": T_HIGH_FPR_TARGET,
        "datasets": args.datasets,
        "species": {},
    }

    for species, animals in all_animals.items():
        print(f"\n{'='*50}")
        print(f"Species: {species}  ({len(animals)} animals total)")
        random.shuffle(animals)

        n_adjust = max(1, int(len(animals) * ADJUST_RATIO))
        adjust_set = animals[:n_adjust]
        test_set = animals[n_adjust:]

        adj = run_split(adjust_set, session, "adjust")
        tst = run_split(test_set, session, "test") if test_set else None

        t_high = adj["t_high"] if adj else 0.9
        print(f"\n  T_high ({species}): {t_high:.4f}")

        # ROC 圖（調整組）
        if adj and adj["_pos_scores"] and adj["_neg_scores"]:
            roc_path = str(args.out_dir / f"roc_{species}.png")
            plot_roc(adj["_pos_scores"], adj["_neg_scores"], species, roc_path, t_high)

        def clean(d):
            if d is None:
                return None
            return {k: v for k, v in d.items() if not k.startswith("_")}

        results["species"][species] = {
            "t_high": t_high,
            "adjust": clean(adj),
            "test": clean(tst),
        }

        print(f"\n  === {species} 結果 ===")
        if adj:
            print(f"  調整組 Top-1: {adj['top1_accuracy']:.1%}  Top-5: {adj['top5_accuracy']:.1%}")
        if tst:
            print(f"  測試組 Top-1: {tst['top1_accuracy']:.1%}  Top-5: {tst['top5_accuracy']:.1%}")
            print(f"  測試組陌生誤認率: {tst['stranger_fp_rate']:.1%}")

    out_path = args.out_dir / "results.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print(f"\nResults saved → {out_path}")


if __name__ == "__main__":
    main()
