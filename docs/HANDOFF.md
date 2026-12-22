# 浪跡 — 交接說明

建立時間：2026-12-22  
目前進度：M0 設計系統（未完成，見「還沒做的事」）

---

## 專案位置

```
/Users/brian/langji/          ← 專案根目錄（有獨立 git repo）
  web/                        ← Next.js 16.5.3 App Router + TypeScript + Tailwind v4
  ai/                         ← FastAPI（尚未建立任何檔案）
  ai/eval/                    ← 回測（尚未建立任何檔案）
  supabase/migrations/        ← 空的，尚未建立 schema
  docs/SPEC.md                ← 目前是 v0.5，需要更新到 v0.7（見下）
  docs/HANDOFF.md             ← 這份文件
  CLAUDE.md                   ← 工作規則，來自 claude-code-kit-2.zip（v0.5 版本）
  .claude/agents/             ← spec-reviewer、ui-reviewer、security-reviewer
  SPEC.md                     ← 根目錄的備份（也是 v0.5）
```

開發伺服器：`cd web && npm run dev -- --port 3100`

---

## 已完成的事

### 專案骨架
- `/Users/brian/langji/` 建立並初始化 git
- `create-next-app` 建立 `web/`，安裝 `@phosphor-icons/react`、`maplibre-gl`

### 設計系統（M0 核心）
- `web/src/styles/tokens.css`：11 個色彩變數（--paper 到 --silhouette）+ 間距、圓角、動畫
- `web/src/app/globals.css`：Tailwind v4 @theme 設定、JFOpenHuninn @font-face、紙紋、prefers-reduced-motion
- `web/src/app/layout.tsx`：Noto Sans TC + IBM Plex Mono（目前用 next/font/google，見「問題」）
- `web/src/lib/config.ts`：Q1–Q15 全部待確認項目，使用規格預設值
- `web/src/lib/copy.ts`：全站介面文字（nav、capture、match、newAnimal、animal、vote、trap、leaderboard、errors）
- `web/src/app/design/page.tsx`：設計系統展示頁，共 10 節（色彩、字體、圖示、剪影、按鈕、標籤、觀察卡、相似度刻度、四種狀態、底部導覽列）
- `web/src/app/page.tsx`：導向 /design
- 4 個自繪剪影元件：CatSitting、CatStanding、DogSitting、DogStanding（SVG path 版，比初版幾何形狀好，但使用者說還不夠好）
- `public/fonts/jf-openhuninn.ttf`：jf open 粉圓字體，本地托管

### Openclipart CC0 剪影（下載但未整合）
下載到 `web/public/silhouettes/`，但還沒處理成可用狀態：
- `cat-sitting.svg`（5.5 KB）✓ 適合使用
- `cat-standing.svg`（6 KB）✓ 適合使用
- `cat-lying.svg`（943 KB）⚠️ 太大，需換一個或壓縮
- `dog-sitting.svg`（181 KB）⚠️ 偏大，需壓縮
- `dog-standing.svg`（36 KB）✓ 適合使用

LICENSES.md 尚未建立，授權資訊尚未記錄。

### 通過兩輪審查的修正（M0 第一次審查）
- config.ts 補上 Q1（appName）、Q3（awsAssumeFreeTier）、Q9/Q10（trialOrgRole/trialUserCount）
- copy.ts 的 `status.loading` 從空字串改為「載入中…」
- design/page.tsx 的色票色塊改用 `var(--xxx)` 而非寫死色碼
- 拍照按鈕移除 `shadow-md`

---

## 待確認的規格版本問題

**重要：docs/SPEC.md 是 v0.5，但使用者在對話中貼上了 v0.7。**

v0.7 的主要變化（需要更新 SPEC 和程式）：

| 項目 | v0.5 | v0.7 |
|---|---|---|
| 誘捕資格 | 需完成課程+機構核准 | 看完安全須知（5分鐘）即可，不需核准 |
| 醫院 | 只有合作醫院 | 任何寵物醫院皆可，公開資料列清單，標示未合作 |
| 任務狀態 | 12 個（含 requested/approved 等）| 10 個（planned/set/trapped/at_vet/neutered/chip_found/already_neutered/vet_declined/released/cancelled） |
| 排行榜名稱 | 好人好事榜 | 排行榜（絕育榜 + 發現榜） |
| 底部導覽 | 行動（HandHeart） | 行動（HandHeart）不變 |
| 剪影規則 | 只能自繪 SVG | 可用 CC0/公有領域網路素材，需記錄授權 |
| 新圖示 | — | Receipt（收據證明） |
| 新 API | — | /trap/clinics、/trap/safety-ack 等 |
| 新資料表 | partners/cages/trap_tasks 等 | clinics、trapper_status（取代 trapper_qualifications）、service_areas、簡化的 trap_tasks |
| EC2 | 平常關機 | 正式上線後全天開機 |
| Q9 | 試用機構帳號 | 動物醫院資料來源（先找政府公開資料）|
| Q13 | 誘捕員只能抓貓 | 狗需額外勾選咬傷風險提醒 |
| Q14 | 籠子看守間隔、距離等 | 60分鐘、6小時門檻、200公尺放回距離 |
| Q15 | 測驗及格分數 | 放回後60天內可用再次目擊驗證 |

**第一件事：把使用者最後貼的 v0.7 完整 SPEC 寫入 docs/SPEC.md。**

---

## 還沒完成的事（依優先順序）

### M0 仍未達到驗收標準

1. **docs/SPEC.md 需更新到 v0.7**（上一個對話沒寫完，使用者貼了完整內容）
2. **config.ts 需更新 Q9、Q13、Q14、Q15**（v0.7 修改了這些）
3. **design/page.tsx 缺少**：
   - 地圖元件展示區（使用者要求串接地圖顯示寵物醫院和動物位置）
   - `Receipt` 圖示（v0.7 新增到圖示對照表）
4. **Openclipart 剪影需要處理**：
   - 建立 `web/public/silhouettes/LICENSES.md`，記錄每張素材的來源和授權
   - 把 SVG fill 改成 `currentColor`，移除內嵌顏色
   - cat-lying.svg 太大（943KB），需換一個或用 svgo 壓縮
   - dog-sitting.svg 偏大（181KB），建議壓縮
   - 把下載的 SVG 整合進設計頁和剪影元件
5. **設計頁面待使用者確認**（使用者說字體展示差、剪影醜，已修改字體展示，剪影尚未完全整合 CC0 版本）
6. **Noto Sans TC + IBM Plex Mono 目前用 next/font/google**，SPEC 要求本地托管。M2 前需改成下載字體檔案放在 `public/fonts/`，並做子集化。

### M0 基礎設施（SPEC v0.7 要求，但需使用者先行動）

以下項目需要使用者提供帳號或購買才能繼續：
- **網域購買**（Q12，尚未確認名稱）
- **Vercel 部署**（需使用者連結 GitHub 並設定環境變數）
- **Supabase 建立正式與開發專案**（需使用者登入 Supabase 並取得 Project ref）
- **GitHub repo 建立並推送**（目前只有本地 git）

SPEC v0.7 的 M0 驗收標準為：「/design 經使用者確認；網域、Vercel、正式與開發 Supabase、CI 都建好，空白網站已能從網域開啟」。

---

## 技術決定記錄

| 決定 | 內容 | 原因 |
|---|---|---|
| Tailwind 設定方式 | 使用 Tailwind v4 CSS-based（@theme block），沒有 tailwind.config.ts | Next.js 16 預設，更簡潔 |
| 字體載入（暫時） | next/font/google 載入 Noto Sans TC 和 IBM Plex Mono | 快速建立，M2 前需改成本地 |
| 開發伺服器 port | 3100 | 避免和其他專案衝突 |
| 剪影方式 | v0.7 後改為 CC0 Openclipart，多種姿勢 | 使用者說自繪太醜 |
| 剪影固定分配 | 同一隻動物每次顯示同一張剪影（依 animal_id hash） | SPEC 16.11 規定 |

---

## 已知問題與風險

1. **SPEC v0.7 未寫入檔案**：對話中貼了完整 v0.7，但還沒寫入 docs/SPEC.md。開工前必須先完成。
2. **字體自行托管**：Noto Sans TC 中文字體很大，子集化需要工具（如 pyftsubset），M2 前要處理。
3. **Openclipart 下載可能不穩定**：curl 加 User-Agent 才能下載，日後若連不上，備案是用自繪的 SVG 元件。
4. **cat-lying.svg 943KB**：需確認內容並壓縮，或換另一個姿勢的 SVG。
5. **基礎設施阻擋 M0 完成**：Vercel + Supabase + 網域都需使用者操作，Claude Code 無法代勞。

---

## 開新對話後的第一步

1. 讀 CLAUDE.md、docs/SPEC.md、docs/HANDOFF.md
2. **把使用者對話中貼的 v0.7 完整 SPEC 寫入 docs/SPEC.md**（若 docs/SPEC.md 仍是 v0.5）
3. 更新 config.ts 的 Q9/Q13/Q14/Q15
4. 在 design/page.tsx 加入 Receipt 圖示和地圖展示區
5. 處理 Openclipart 剪影並建立 LICENSES.md
6. 請使用者確認 /design 頁面
7. 詢問使用者是否已購買網域、是否需要協助設定 Vercel 和 Supabase