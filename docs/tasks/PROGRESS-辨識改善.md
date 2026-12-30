# 辨識改善 v1 — 進度與設計決定

> 對應任務文件：`docs/tasks/TASK-辨識改善-v1.md`
> 最後更新：2026-12-29

---

## 步驟 0：現況分析（已完成）

### 偵測（`ai/main.py` → `/detect`）
`hustvl/yolos-tiny` 回傳所有貓狗 bounding box + confidence。門檻 `threshold=0.5` 硬寫在程式碼裡。

### 裁切（`ai/main.py` → `/embed`）
```python
pad_x = (x2 - x1) * 0.1
crop = img.crop(...)
crop = crop.resize((224, 224), Image.LANCZOS)   # ← 直接拉伸，沒補正方形
```
短邊不補邊就直接拉伸，動物外觀會變形。

### 算向量（`ai/main.py` → `embed_crop()`）
目前用 **CLIP ViT-B/32**（`openai/clip-vit-base-patch32`），512-dim L2-normalized。  
`MODEL_VERSION = "clip-vit-b32-v1"`，無 `embedding_version`，無翻轉增強。

### 比對 SQL（`supabase/migrations/20261222000003_embeddings_512.sql`）
```sql
-- embeddings 表 → sightings 表 → animals 表
-- GROUP BY animal_id，取 MAX(1 - cosine_distance)
-- 兩段：nearby_animals（方形框內 ±deg）+ far_animals（補到 5 筆）
-- 只比對相同 model_version
```
- 方形框會讓角落距離超過 500m/2km（貓/狗門檻）
- 每隻動物只有一個代表向量（MAX），非任務要求的多張向量彙整

### 資料表現況
| 表 | 說明 |
|---|---|
| `sightings` | 每次拍照一筆，含 photo_path、crop_path、lat/lng、status |
| `embeddings` | 主鍵 `(sighting_id, model_version)`，每次目擊對一個版本存一筆向量 |
| `match_candidates` | top 5 候選，`(sighting_id, animal_id, rank, similarity, nearby)` |
| `animal_embeddings` | **尚不存在**，待新建 |

### 上傳流程（`web/src/app/api/sightings/route.ts`）
1. POST photo → 呼叫 `/detect`
2. 移除 EXIF（sharp），**存 Storage**
3. 建 sighting（status: draft）
4. 若多隻偵測 → 回傳 `needs_selection: true`，讓玩家選
5. 若一隻 → 呼叫 `/embed`（帶 box 座標），存向量，呼叫 `find_candidates` RPC，存 `match_candidates`

品質門槛：**目前完全沒有**。

---

## 設計決定

### 決定 A：兩表並存（Brian 確認）
- `embeddings` 舊表保留，繼續給現有流程用（過渡期）
- `animal_embeddings` 新表給新流程用（審核通過時寫入，刪除/判錯時同步刪除）
- `find_candidates_v2` 新函數驗證沒問題後，舊呼叫要移除，不長期留兩套

### 補充決定 1：換向量模型
- 舊模型 CLIP ViT-B/32 是通用模型，不適合分辨個體，**棄用**
- 新模型：`open-noodle/pet-recognition-large`（Apache-2.0，同樣 512 維）
- 在步驟 3（翻轉增強）一起換，`embedding_version = "pet-large-crop-flip-v1"`
- backfill 全部重算成新版本
- 回測多加一組「CLIP 原做法」當基準，讓差別可見

### 補充決定 2：多隻動物保留讓玩家選的流程
- 任務文件「步驟 1 第 5 點」（多隻時回傳 `multiple_animals` 擋下）**作廢**
- 繼續用現在的 `needs_selection: true` 讓玩家選要比對哪一隻
- 品質門槛只針對解析度、模糊、偵測信心，不擋多隻情況

### 補充決定 3：品質檢查在存 Storage 之前
- 被擋下的照片**不能存入 Storage**
- 新順序：`/detect` → 品質檢查 → 移除 EXIF → 存 Storage → 建 sighting → `/embed`
- 被擋下時直接回傳原因代碼，不建立任何紀錄

### 補充決定 4：地點篩選改用實際距離
- 現有方形框（`abs(lat - p_lat) <= deg`）角落距離超過門檻
- 改用 Haversine 距離判斷：貓 500m、狗 2km
- 更新 `find_candidates_v2` 的篩選邏輯

### 補充決定 5：Sibetan 資料集不能 commit
- `ai/backtest/sibetan/` 加入 `.gitignore`
- 開始前確認 `git status` 沒有大量意外檔案

### 補充決定 6：animal_embeddings 寫入與刪除時機
- **寫入時機**：目擊審核通過（`sightings.status` 變成 `confirmed`）時寫入
- **刪除時機**：照片被刪除或判定錯誤（`detached`/`rejected`）時同步刪除對應向量
- `find_candidates_v2` 驗證通過後，舊版 `find_candidates` 呼叫全部移除

---

## 打算新增或修改的檔案

### AI 服務
| 動作 | 檔案 | 對應步驟 |
|------|------|---------|
| 新增 | `ai/config.py` — 所有門檻與權重 | 步驟 1+2 |
| 修改 | `ai/main.py` — 修裁切正方形補邊 | 步驟 1 |
| 修改 | `ai/main.py` — 加品質門槛（config 讀取）| 步驟 2 |
| 修改 | `ai/main.py` — 換 pet-large 模型、加翻轉增強、`embedding_version` | 步驟 3 |
| 新增 | `ai/backtest/run.py` — 回測腳本 | 步驟 6 |
| 新增 | `ai/backtest/sibetan/`（.gitignore） | 步驟 6 |

### Web API
| 動作 | 檔案 | 對應步驟 |
|------|------|---------|
| 修改 | `web/src/app/api/sightings/route.ts` — 品質門槛前置、quality log 欄位、animal_embeddings 寫入 | 步驟 2+4 |
| 修改 | `web/src/lib/copy.ts` — 品質門槛前端提示文字 | 步驟 2 |
| 修改（確認） | `web/src/app/capture/page.tsx` — 顯示品質原因 | 步驟 2 |

### Migrations
| 名稱 | 內容 | 對應步驟 |
|------|------|---------|
| `20261229000001_animal_embeddings.sql` | 新表 + HNSW cosine 索引 + RLS | 步驟 4 |
| `20261229000002_find_candidates_v2.sql` | 改寫函數：Haversine 距離、animal_embeddings、max/top3_mean | 步驟 4+5 |
| `20261229000003_quality_log.sql` | sightings 加 quality_confidence/quality_box_px/quality_blur | 步驟 2 |

---

## 進度

- [x] 步驟 0：現況分析、設計決定確認
- [x] 步驟 1：修正裁切（補正方形，`pad_to_square`）
- [x] 步驟 2：品質檢查（AI 端：low_confidence / too_small / too_blurry；Web 端先 embed 再存）
- [x] 步驟 3：換模型 open-noodle/pet-recognition-large + 翻轉增強（`embed_with_flip`）
- [x] 步驟 4：animal_embeddings 表 + find_candidates_v2（Haversine）+ backfill.py
- [x] 步驟 5：用表單資料調整排序（candidates endpoint 降分 + 衝突提示）
- [~] 步驟 6：回測腳本 `ai/backtest/run.py` 已寫，在本機 20 隻動物跑中（背景執行）
- [x] 步驟 7：單元測試（Python 22 個、TS 17 個全通過）
- [ ] 步驟 8：部署（等 Brian 確認回測報告後執行）

## 已修改的檔案（步驟 1-7）

| 檔案 | 動作 | 說明 |
|------|------|------|
| `.gitignore` | 修改 | 加 `ai/backtest/sibetan/` |
| `ai/config.py` | 新增 | 所有門檻與權重 |
| `ai/main.py` | 重寫 | 新模型、square crop、品質門槛、翻轉增強 |
| `ai/Dockerfile` | 修改 | 預下載新模型，COPY config.py |
| `ai/backfill.py` | 新增 | 重算所有已確認目擊的向量 |
| `supabase/migrations/20261229000001_animal_embeddings.sql` | 新增 | animal_embeddings 表、觸發器 |
| `supabase/migrations/20261229000002_find_candidates_v2.sql` | 新增 | haversine_m + find_candidates_v2 |
| `supabase/migrations/20261229000003_quality_log.sql` | 新增 | sightings 加品質記錄欄 |
| `web/src/lib/copy.ts` | 修改 | 加 qualityErrors 品質提示文字 |
| `web/src/app/api/sightings/route.ts` | 重寫 | embed 前品質檢查、多隻不存、v2 比對 |
| `web/src/app/api/sightings/[id]/select-animal/route.ts` | 修改 | 傳遞 quality_failed 錯誤 |
| `web/src/app/capture/page.tsx` | 修改 | inline 多隻選擇 UI、品質錯誤訊息 |
| `ai/backtest/run.py` | 新增 | A-E 五組合回測腳本 |
| `ai/tests/test_main.py` | 新增 | Python 單元測試（22 個） |
| `web/src/lib/__tests__/match-penalties.test.ts` | 新增 | TS 降分邏輯測試（17 個） |
| `web/vitest.config.ts` | 新增 | vitest 路徑設定 |
| `web/package.json` | 修改 | 加 test script、vitest + vite 依賴 |
