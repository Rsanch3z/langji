FROM python:3.11-slim

WORKDIR /app

# 系統依賴（Pillow 需要 libgl）
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgl1-mesa-glx \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

# 先裝 CPU-only torch（EC2 無 GPU），體積更小
RUN pip install --no-cache-dir torch==2.4.0 --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py .

# 預先下載模型（build time，讓 container 啟動後直接可用）
RUN python - <<'EOF'
from transformers import AutoImageProcessor, AutoModelForObjectDetection
from transformers import CLIPImageProcessor, CLIPVisionModelWithProjection
AutoImageProcessor.from_pretrained("hustvl/yolos-tiny")
AutoModelForObjectDetection.from_pretrained("hustvl/yolos-tiny")
CLIPImageProcessor.from_pretrained("openai/clip-vit-base-patch32")
CLIPVisionModelWithProjection.from_pretrained("openai/clip-vit-base-patch32")
print("Models cached.")
EOF

# HF Spaces 要求 7860；EC2 或本機用 8000
ARG PORT=7860
ENV PORT=${PORT}

EXPOSE ${PORT}

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT}"]
