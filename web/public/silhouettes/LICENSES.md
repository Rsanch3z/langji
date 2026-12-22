# 剪影素材授權記錄

依 SPEC 16.11 節規定，所有剪影素材必須在此記錄。
FreeSVG.org 與 Openclipart 均採 CC0（公有領域）授權，可免費商業使用，不需署名。

## 目前使用中

| 檔名 | 來源 | 授權 | 原始 URL |
|---|---|---|---|
| cat-sit2-opt.svg | FreeSVG.org #37918 (OpenClipart) | CC0 / 公有領域 | https://freesvg.org/cat-silhouette |
| cat-walk-opt.svg | FreeSVG.org #79887 (OpenClipart) | CC0 / 公有領域 | https://freesvg.org/elegant-cat-vector-silhouette |
| cat-leap-opt.svg | FreeSVG.org #177960 (OpenClipart) | CC0 / 公有領域 | https://freesvg.org/leaping-cat-silhouette |
| dog-stand2-opt.svg | FreeSVG.org #208316 | CC0 / 公有領域 | https://freesvg.org/dog-vector-silhouette |
| dog-collar-opt.svg | FreeSVG.org #208762 | CC0 / 公有領域 | https://freesvg.org/black-dog-silhouette |

## 舊版（已停用，可刪除）

| 檔名 | 備注 |
|---|---|
| cat-sitting-opt.svg | Openclipart，外形過於簡陋 |
| cat-standing-opt.svg | Openclipart，外形過於簡陋 |
| cat-lying-opt.svg | Openclipart，外形過於簡陋 |
| dog-sitting-opt.svg | Openclipart，外形過於簡陋 |
| dog-standing-opt.svg | Openclipart，外形過於簡陋 |

## 處理說明

原始檔案下載後做以下處理（不影響授權）：
- 以 svgo --multipass 壓縮
- 在根 `<svg>` 加入 `fill="currentColor"`，使顏色可由 CSS 控制
- 移除固定 width/height，改由 CSS 控制尺寸
- 未修改原始圖形路徑

## 引用頁面

依 SPEC 規定，在 `/about` 頁面列出以下來源：
> 動物剪影圖示來自 [FreeSVG.org](https://freesvg.org)（OpenClipart），採 CC0 公有領域授權。
