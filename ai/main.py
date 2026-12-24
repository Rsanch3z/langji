"""
浪跡 AI 服務
POST /detect  — 偵測圖片中的貓狗，回傳種類 + 外框
POST /embed   — 裁切後產生 512 維特徵碼（CLIP ViT-B/32 vision projection）
GET  /health  — 模型載入狀態
"""

import io
import os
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
    CLIPImageProcessor,
    CLIPVisionModelWithProjection,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

API_KEY = os.environ.get("AI_SERVICE_KEY", "dev-key-change-in-prod")
DEVICE = (
    "mps" if torch.backends.mps.is_available()
    else "cuda" if torch.cuda.is_available()
    else "cpu"
)
EMBED_MODEL_ID = "openai/clip-vit-base-patch32"
MODEL_VERSION = "clip-vit-b32-v1"

# ── 全域模型物件 ──────────────────────────────────────────────
detect_processor = None
detect_model = None
embed_processor = None
embed_model = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global detect_processor, detect_model, embed_processor, embed_model
    logger.info(f"Loading models on {DEVICE}…")

    detect_processor = AutoImageProcessor.from_pretrained("hustvl/yolos-tiny")
    detect_model = AutoModelForObjectDetection.from_pretrained("hustvl/yolos-tiny").to(DEVICE)
    detect_model.eval()
    logger.info("Detection model loaded (yolos-tiny)")

    # CLIP ViT-B/32 vision projection → 512-dim L2-normalized（符合 DB vector(512)）
    embed_processor = CLIPImageProcessor.from_pretrained(EMBED_MODEL_ID)
    embed_model = CLIPVisionModelWithProjection.from_pretrained(EMBED_MODEL_ID).to(DEVICE)
    embed_model.eval()
    logger.info(f"Embedding model loaded ({EMBED_MODEL_ID}, 512-dim)")

    yield
    logger.info("Shutting down")


app = FastAPI(title="浪跡 AI 服務", lifespan=lifespan)

COCO_LABELS = {15: "cat", 16: "dog"}  # COCO 類別 15=cat 16=dog


def check_key(x_api_key: str | None):
    if x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")


def load_image(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data)).convert("RGB")


def embed_crop(crop: Image.Image) -> np.ndarray:
    """裁切圖 → 512-dim L2-normalized embedding（CLIP ViT-B/32 image_embeds）。"""
    inputs = embed_processor(images=crop, return_tensors="pt").to(DEVICE)
    with torch.no_grad():
        outputs = embed_model(**inputs)
    # CLIPVisionModelWithProjection outputs image_embeds: (1, 512), already projected
    vec = outputs.image_embeds.squeeze(0).float().cpu().numpy()
    norm = np.linalg.norm(vec)
    return vec / (norm + 1e-8)


# ── /health ──────────────────────────────────────────────────
@app.get("/health")
def health():
    return {
        "status": "ok" if detect_model and embed_model else "loading",
        "device": DEVICE,
        "model_version": MODEL_VERSION,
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
        outputs, threshold=0.5, target_sizes=target_sizes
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
    x_api_key: Annotated[str | None, Header()] = None,
):
    check_key(x_api_key)
    img = load_image(await file.read())

    # 裁切動物區域（加 10% padding），縮放到 224x224（SPEC 7.2）
    w, h = img.size
    pad_x = (x2 - x1) * 0.1
    pad_y = (y2 - y1) * 0.1
    crop = img.crop((
        max(0, x1 - pad_x), max(0, y1 - pad_y),
        min(w, x2 + pad_x), min(h, y2 + pad_y),
    ))
    crop = crop.resize((224, 224), Image.LANCZOS)

    vec = embed_crop(crop)

    buf = io.BytesIO()
    crop.save(buf, format="JPEG", quality=85)
    buf.seek(0)
    import base64
    crop_b64 = base64.b64encode(buf.read()).decode()

    return JSONResponse({
        "embedding": vec.tolist(),
        "model_version": MODEL_VERSION,
        "embed_dim": 512,
        "crop_b64": crop_b64,
    })


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
