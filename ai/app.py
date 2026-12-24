"""
HF Spaces 入口點（Gradio SDK）。
把 main.py 的 FastAPI app 掛上最小 Gradio UI，在 port 7860 啟動。
API 路由（/health, /detect, /embed）不變，需要 x-api-key header。
"""

import uvicorn
import gradio as gr
from main import app  # FastAPI app + lifespan（模型在此載入）

with gr.Blocks(title="浪跡 AI Service") as demo:
    gr.Markdown(
        "## 🐾 浪跡 AI Service\n\n"
        "| 端點 | 方法 | 說明 |\n"
        "|------|------|------|\n"
        "| `/health` | GET | 服務狀態（無需金鑰）|\n"
        "| `/detect` | POST | 偵測照片中的貓狗（需 x-api-key）|\n"
        "| `/embed` | POST | 產生 512-dim 特徵碼（需 x-api-key）|"
    )

# 把 Gradio UI 掛在 /ui，其他路由繼續由 FastAPI 處理
app = gr.mount_gradio_app(app, demo, path="/ui")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=7860)
