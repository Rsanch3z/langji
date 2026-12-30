"""
浪跡 AI 服務
POST /detect  — 偵測圖片中的貓狗，回傳種類 + 外框
POST /embed   — 裁切＋品質檢查＋翻轉增強後產生 512 維特徵碼
GET  /health  — 模型載入狀態
"""

import io
import base64
import logging
from contextlib import asynccontextmanager
from typing import Annotated

import numpy as np
import torch
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from PIL import Image
from transformers import (
    AutoImageProcessor,
    AutoModelForObjectDetection,
    AutoModel,
)

import config

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

API_KEY = __import__("os").environ.get("AI_SERVICE_KEY", "dev-key-change-in-prod")
DEVICE = (
    "mps" if torch.backends.mps.is_available()
    else "cuda" if torch.cuda.is_available()
    else "cpu"
)

COCO_LABELS = {15: "cat", 16: "dog"}

# ── 全域模型物件 ──────────────────────────────────────────────
detect_processor = None
detect_model = None
embed_processor = None
embed_model = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global detect_processor, detect_model, embed_processor, embed_model
    if API_KEY == "dev-key-change-in-prod":
        raise RuntimeError("AI_SERVICE_KEY must be changed before running in production")
    logger.info(f"Loading models on {DEVICE}…")

    detect_processor = AutoImageProcessor.from_pretrained(config.DETECT_MODEL_ID)
    detect_model = AutoModelForObjectDetection.from_pretrained(config.DETECT_MODEL_ID).to(DEVICE)
    detect_model.eval()
    logger.info(f"Detection model loaded ({config.DETECT_MODEL_ID})")

    embed_processor = AutoImageProcessor.from_pretrained(config.EMBED_MODEL_ID)
    embed_model = AutoModel.from_pretrained(config.EMBED_MODEL_ID).to(DEVICE)
    embed_model.eval()
    logger.info(f"Embedding model loaded ({config.EMBED_MODEL_ID}, version={config.EMBEDDING_VERSION})")

    yield
    logger.info("Shutting down")


app = FastAPI(title="浪跡 AI 服務", lifespan=lifespan)


def check_key(x_api_key: str | None):
    if x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")


def load_image(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data)).convert("RGB")


def pad_to_square(img: Image.Image) -> Image.Image:
    """短邊補黑邊成正方形，不拉伸變形。"""
    w, h = img.size
    if w == h:
        return img
    size = max(w, h)
    result = Image.new("RGB", (size, size), (0, 0, 0))
    result.paste(img, ((size - w) // 2, (size - h) // 2))
    return result


def laplacian_variance(img: Image.Image) -> float:
    """Laplacian 變異數：值越低表示越模糊。"""
    gray = np.array(img.convert("L"), dtype=np.float64)
    lap = (
        gray[:-2, 1:-1] + gray[2:, 1:-1]
        + gray[1:-1, :-2] + gray[1:-1, 2:]
        - 4 * gray[1:-1, 1:-1]
    )
    return float(lap.var())


def _forward_embedding(crop: Image.Image) -> np.ndarray:
    """單張裁切圖 → 512-dim L2-normalized embedding。"""
    inputs = embed_processor(images=crop, return_tensors="pt").to(DEVICE)
    with torch.no_grad():
        outputs = embed_model(**inputs)
    # open-noodle/pet-recognition-large: pooler_output [1, 512]
    # 若無 pooler_output 則退回 CLS token
    if hasattr(outputs, "pooler_output") and outputs.pooler_output is not None:
        vec = outputs.pooler_output.squeeze(0).float().cpu().numpy()
    else:
        vec = outputs.last_hidden_state[:, 0, :].squeeze(0).float().cpu().numpy()
    norm = np.linalg.norm(vec)
    return vec / (norm + 1e-8)


def embed_with_flip(crop: Image.Image) -> np.ndarray:
    """翻轉增強：原圖與水平翻轉各算一次向量後平均再 normalize。"""
    v1 = _forward_embedding(crop)
    v2 = _forward_embedding(crop.transpose(Image.FLIP_LEFT_RIGHT))
    combined = (v1 + v2) / 2.0
    norm = np.linalg.norm(combined)
    return combined / (norm + 1e-8)


def compute_quality_score(box_min_px: float, blur_score: float) -> float:
    """品質分數 0–1，越高越好，用於 animal_embeddings 淘汰最舊/最差向量。"""
    return min(blur_score / 100.0, 1.0) * 0.5 + min(box_min_px / 400.0, 1.0) * 0.5


# ── /health ──────────────────────────────────────────────────
@app.get("/health")
def health():
    return {
        "status": "ok" if detect_model and embed_model else "loading",
        "device": DEVICE,
        "embedding_version": config.EMBEDDING_VERSION,
        "embed_model": config.EMBED_MODEL_ID,
        "embed_dim": 512,
    }


# ── /detect ──────────────────────────────────────────────────
@app.post("/detect")
async def detect(
    file: UploadFile = File(...),
    x_api_key: Annotated[str | None, Header()] = None,
):
    check_key(x_api_key)
    img = load_image(await file.read())
    w, h = img.size

    inputs = detect_processor(images=img, return_tensors="pt").to(DEVICE)
    with torch.no_grad():
        outputs = detect_model(**inputs)

    target_sizes = torch.tensor([[h, w]], device=DEVICE)
    results = detect_processor.post_process_object_detection(
        outputs, threshold=config.DETECT_THRESHOLD, target_sizes=target_sizes
    )[0]

    detections = []
    for score, label, box in zip(results["scores"], results["labels"], results["boxes"]):
        label_id = label.item()
        if label_id not in COCO_LABELS:
            continue
        x1, y1, x2, y2 = [round(v, 1) for v in box.tolist()]
        detections.append({
            "species": COCO_LABELS[label_id],
            "confidence": round(score.item(), 4),
            "box": {"x1": x1, "y1": y1, "x2": x2, "y2": y2},
        })

    detections.sort(key=lambda d: d["confidence"], reverse=True)
    return {"detections": detections, "image_size": {"w": w, "h": h}}


# ── /embed ────────────────────────────────────────────────────
@app.post("/embed")
async def embed(
    file: UploadFile = File(...),
    x1: float = Form(0),
    y1: float = Form(0),
    x2: float = Form(...),
    y2: float = Form(...),
    confidence: float = Form(1.0),
    x_api_key: Annotated[str | None, Header()] = None,
):
    check_key(x_api_key)
    img = load_image(await file.read())
    w, h = img.size

    # 框的原始尺寸（品質檢查用）
    box_w = x2 - x1
    box_h = y2 - y1
    box_min_px = min(box_w, box_h)

    # ── 品質檢查 1/2：信心與框大小（不需裁切）────────────────────
    if confidence < config.QUALITY_LOW_CONFIDENCE:
        return JSONResponse({
            "quality_failed": True,
            "reason": "low_confidence",
            "quality_metrics": {
                "confidence": confidence,
                "box_min_px": box_min_px,
                "blur_score": None,
                "quality_score": None,
            },
        })

    if box_min_px < config.QUALITY_TOO_SMALL_PX:
        return JSONResponse({
            "quality_failed": True,
            "reason": "too_small",
            "quality_metrics": {
                "confidence": confidence,
                "box_min_px": box_min_px,
                "blur_score": None,
                "quality_score": None,
            },
        })

    # ── 裁切：10% padding + 補正方形 ─────────────────────────────
    pad_x = box_w * config.CROP_PADDING
    pad_y = box_h * config.CROP_PADDING
    crop = img.crop((
        max(0, x1 - pad_x), max(0, y1 - pad_y),
        min(w, x2 + pad_x), min(h, y2 + pad_y),
    ))
    crop = pad_to_square(crop)
    crop = crop.resize((config.EMBED_INPUT_SIZE, config.EMBED_INPUT_SIZE), Image.LANCZOS)

    # ── 品質檢查 2/2：模糊度（裁切後才算）────────────────────────
    blur_score = laplacian_variance(crop)
    quality_metrics = {
        "confidence": confidence,
        "box_min_px": box_min_px,
        "blur_score": blur_score,
        "quality_score": compute_quality_score(box_min_px, blur_score),
    }

    if blur_score < config.QUALITY_TOO_BLURRY:
        return JSONResponse({
            "quality_failed": True,
            "reason": "too_blurry",
            "quality_metrics": quality_metrics,
        })

    # ── 翻轉增強後算向量 ──────────────────────────────────────────
    vec = embed_with_flip(crop)

    # ── 裁切圖 base64（供存檔用）─────────────────────────────────
    buf = io.BytesIO()
    crop.save(buf, format="JPEG", quality=85)
    crop_b64 = base64.b64encode(buf.getvalue()).decode()

    return JSONResponse({
        "embedding": vec.tolist(),
        "embedding_version": config.EMBEDDING_VERSION,
        "embed_dim": 512,
        "crop_b64": crop_b64,
        "quality_metrics": quality_metrics,
    })


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
