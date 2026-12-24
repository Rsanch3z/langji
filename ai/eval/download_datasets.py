"""
下載回測資料集到 ai/eval/data/

Sibetan:       https://www.lirmm.fr/YT-BB-Dog_Sibetan/files/Sibetan.zip  (CC BY 4.0, 狗)
Cat Individual: https://www.kaggle.com/datasets/crawford/cat-dataset → 手動下載
                或從 Hugging Face: hf://datasets/nickmuchi/cat-dataset

用法：
  python download_datasets.py --datasets sibetan
  python download_datasets.py --datasets sibetan cat_individual
"""

import argparse
import shutil
import sys
import urllib.request
import zipfile
from pathlib import Path

DATA_ROOT = Path(__file__).parent / "data"

DATASETS = {
    "sibetan": {
        "url": "https://www.lirmm.fr/YT-BB-Dog_Sibetan/files/Sibetan.zip",
        "out_dir": "sibetan",
        "zip_inner": "Sibetan",
        "species": "dog",
    },
}


def download(url: str, dest: Path) -> None:
    print(f"Downloading {url}")

    def _progress(count: int, block: int, total: int) -> None:
        done = count * block
        if total > 0:
            pct = min(int(done * 100 / total), 100)
            mb = done / 1024 / 1024
            print(f"\r  {pct}%  ({mb:.1f} MB)", end="", flush=True)

    urllib.request.urlretrieve(url, dest, _progress)
    print()


def extract_sibetan(zip_path: Path, out_dir: Path) -> None:
    print(f"Extracting to {out_dir}…")
    out_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path) as zf:
        members = zf.namelist()
        # Sibetan.zip contains Sibetan/<animal_id>/<img>.jpg
        # We want data/sibetan/<animal_id>/<img>.jpg
        for member in members:
            parts = Path(member).parts
            if len(parts) < 2:
                continue
            # strip first component (Sibetan/)
            rel = Path(*parts[1:])
            if not str(rel).endswith(('.jpg', '.jpeg', '.png')):
                continue
            dest = out_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(member) as src, open(dest, "wb") as dst:
                shutil.copyfileobj(src, dst)

    # count animals
    animals = [d for d in out_dir.iterdir() if d.is_dir()]
    total_imgs = sum(len(list(d.glob("*"))) for d in animals)
    print(f"  {len(animals)} animals, {total_imgs} images")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--datasets", nargs="+", default=["sibetan"],
        choices=list(DATASETS.keys()),
        help="要下載的資料集",
    )
    args = parser.parse_args()

    for ds in args.datasets:
        cfg = DATASETS[ds]
        out_dir = DATA_ROOT / cfg["out_dir"]

        if out_dir.exists() and any(out_dir.iterdir()):
            print(f"[skip] {ds}: {out_dir} already exists and is non-empty")
            continue

        zip_path = DATA_ROOT / f"{ds}.zip"
        DATA_ROOT.mkdir(parents=True, exist_ok=True)

        download(cfg["url"], zip_path)

        if ds == "sibetan":
            extract_sibetan(zip_path, out_dir)

        zip_path.unlink(missing_ok=True)
        print(f"[done] {ds} → {out_dir}")


if __name__ == "__main__":
    main()
