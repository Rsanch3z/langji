"""
AI 服務設定 — 所有門檻與權重集中於此，不寫死在程式裡。
數字是暫定值，待用真實資料校正（TASK §2, §5）。
"""
import os

# ── 偵測模型 ──────────────────────────────────────────────────
DETECT_MODEL_ID = "hustvl/yolos-tiny"
DETECT_THRESHOLD = float(os.environ.get("DETECT_THRESHOLD", "0.5"))

# ── 特徵模型（Vertex AI Multimodal Embedding）─────────────────
VERTEX_PROJECT  = os.environ.get("VERTEX_PROJECT", "langji-ai")
VERTEX_LOCATION = os.environ.get("VERTEX_LOCATION", "asia-east1")
EMBEDDING_VERSION = os.environ.get("EMBEDDING_VERSION", "vertex-multimodal-512-v1")
EMBED_INPUT_SIZE = 224  # 裁切後 resize 邊長（送給 Vertex AI 前）
EMBED_DIM = 512         # Vertex AI 支援 128/256/512/1408

# ── 裁切 ──────────────────────────────────────────────────────
CROP_PADDING = float(os.environ.get("CROP_PADDING", "0.1"))   # 框往外擴 10%

# ── 品質門檻 ──────────────────────────────────────────────────
QUALITY_LOW_CONFIDENCE = float(os.environ.get("QUALITY_LOW_CONFIDENCE", "0.5"))
QUALITY_TOO_SMALL_PX   = float(os.environ.get("QUALITY_TOO_SMALL_PX",   "96"))   # 裁切前框短邊 px
QUALITY_TOO_BLURRY     = float(os.environ.get("QUALITY_TOO_BLURRY",     "60"))   # Laplacian 變異數

# ── 比對權重（步驟 5，暫定值）──────────────────────────────────
PENALTY_SEX_MISMATCH       = float(os.environ.get("PENALTY_SEX_MISMATCH",   "0.05"))
PENALTY_COLOR_MISMATCH     = float(os.environ.get("PENALTY_COLOR_MISMATCH", "0.05"))
PENALTY_COLOR_NEAR         = float(os.environ.get("PENALTY_COLOR_NEAR",     "0.02"))
PENALTY_EAR_NOTCH_MISMATCH = float(os.environ.get("PENALTY_EAR_NOTCH",     "0.05"))

# ── 多向量彙整模式（'max' | 'top3_mean'）────────────────────────
AGGREGATION_MODE = os.environ.get("AGGREGATION_MODE", "max")
