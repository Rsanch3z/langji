# 浪跡（暫名）系統說明書

版本 0.14，2026-12-29
用途：給隊友理解系統，並交給 Claude Code 實作
比賽：AI for Pets，收容主題，交件截止 2027-01-06 17:00

---

## 0. 給 Claude Code 的工作規則

1. 先讀完整份文件再開始寫程式。
2. 標記為【已定案】的規則不要自行更改。覺得有問題時先提問。
3. 標記為【待確認】的項目先照預設值做，並集中放在 `config`，不要寫死在程式各處。
4. 第 13 節的問題如果會影響正在做的里程碑，先問使用者再動工。
5. 一次只做一個里程碑，做完跑該里程碑的驗收項目，再回報結果。
6. 不可以編造準確率、相似度門檻或統計數字。沒有跑過回測的數字一律顯示「尚未測試」。
7. 示意資料一律標 `is_demo = true`，畫面上也要看得出來。
9. 所有畫面必須遵守第 16 節的 UI 規範。新增任何畫面前，先確認用到的元件與圖示都在第 16 節的清單內，不在清單內的先問。
8. 模型、套件和資料集在使用前，先打開它的頁面確認授權、檔名和輸入格式。

---

## 1. 產品概要

**一句話**：把路人零散的照片，接成每一隻浪浪的長期紀錄。

**問題**：路上的流浪貓狗被很多人看過，但沒有人知道看到的是不是同一隻、牠去過哪裡、有沒有絕育。

**做法**：使用者拍照，系統辨識是舊的還是新的。舊的接上牠的歷史，新的建立檔案。玩家用圖鑑的方式參與，政府和動保團體取得完整的追蹤資料。系統找出可能未絕育的動物後，經過訓練的民眾可以借誘捕籠、送合作獸醫院絕育、放回原地，結果自動寫回那隻動物的檔案。

**完整循環**：觀察 → 辨識 → 追蹤 → 找出未絕育 → 誘捕 → 絕育 → 放回 → 繼續追蹤，確認牠回到原本的地方。

**和一般收集遊戲的差別**：重點是同一隻動物的持續追蹤、絕育狀態和目擊範圍。圖鑑是讓人願意持續拍的方法。

**第一版範圍【已定案】**

- 支援貓和狗
- **正式上線**，有自己的網域，任何人都能註冊使用，不只在 localhost
- 網頁版，手機和電腦都能用，不上架 App
- 功能完整，包含追蹤、圖鑑、投票、機構後台、誘捕絕育循環、排行榜，**不可刪減**

**誘捕功能**：任何人都可以使用，自費到任何寵物醫院絕育。醫院先列出公開資料中的動物醫院，標示未合作。

**第一版不做**

- 好友、聊天
- 線上捐款或付款，補助申請由合作團體自行向政府辦理
- 疾病診斷
- 族群數量推估與減量模擬（可以在提案中列為延伸計畫）

---

## 2. 使用者角色【已定案】

| 角色 | 是誰 | 看得到什麼 |
|---|---|---|
| 玩家 `player` | 一般民眾 | 收藏過的動物看完整資料，沒收藏的只看剪影 |
| 機構 `org` | 政府單位、動保團體，經管理員審核 | 全部動物、全部照片、精確位置、匯出、審核誘捕員與誘捕申請 |
| 獸醫院 `vet` | 合作動物醫院，由機構邀請 | 送到該院的動物、晶片掃描與手術結果填寫 |
| 借籠點 `station` | 保管誘捕籠的地點，例如動保處、協會、合作商店，由機構邀請 | 該點的籠子、借出與歸還 |
| 管理員 `admin` | 開發團隊 | 全部權限，加上帳號審核、合併檔案、處理檢舉 |

**誘捕**：所有玩家都能做，第一次前看完安全須知即可。機構可以對違規使用者暫停誘捕與排名資格。獸醫院、借籠點帳號是選用的，有合作對象時才啟用。

**介面分三種**

| 介面 | 對象 | 裝置 |
|---|---|---|
| 觀察員介面 | 玩家、誘捕員 | 手機優先，底部導覽列 |
| 夥伴介面 | 獸醫院、借籠點 | 手機與平板，只有任務清單和掃描，越簡單越好 |
| 監督後台 | 機構、管理員 | 電腦優先，左側導覽列與表格 |

同一個帳號只會看到自己角色的介面。機構人員如果也想玩，用另一個玩家帳號。

### 權限對照

| 資料 | 玩家未收藏 | 玩家已收藏 | 機構 | 管理員 |
|---|---|---|---|---|
| 種類（貓或狗） | 可 | 可 | 可 | 可 |
| 名字 | 不可 | 可 | 可 | 可 |
| 照片 | 不可，例外見 5.3 | 可 | 可 | 可 |
| 毛色與特徵 | 不可，例外見 5.3 | 可 | 可 | 可 |
| 位置 | 模糊區域 | 精確位置 | 精確位置 | 精確位置 |
| 歷史時間軸 | 不可 | 可 | 可 | 可 |
| 絕育狀態 | 不可 | 可 | 可，可修改 | 可，可修改 |
| 回報者身分 | 不可 | 只有暱稱 | 只有暱稱 | 可 |
| 匯出 CSV | 不可 | 不可 | 可 | 可 |

獸醫院只看得到送到該院的動物的編號、照片、特徵、捕捉地點與晶片欄位，看不到其他動物和目擊軌跡。借籠點只看得到籠子與借用人暱稱、電話。

機構帳號由使用者送出申請，管理員核准後才生效。不可以讓使用者自己選成機構。

---

## 3. 圖鑑規則【已定案】

1. 沒收藏的動物顯示成剪影，不顯示照片和名字，名稱位置顯示「？？？」。
2. 剪影使用通用的貓或狗圖示，不用真實照片去背，避免洩漏外觀。
3. 玩家拍到照片後，系統才用照片和毛色列出可能的幾隻給玩家選。
4. 玩家確認是哪一隻，並通過 5.4 的解鎖條件後，才看得到該動物的完整資料。
5. 剪影會放在地圖的模糊區域上。
6. 收藏後可以看到該動物的全部精確位置。

**保護開關【待確認，預設開啟】**
機構或管理員可以把單一動物設為「受保護」。設定後，玩家即使收藏過也只看到模糊區域。用在懷孕、帶幼崽、受傷，或有人反映遭到騷擾的動物。這是對第 6 點的安全補充，因為公開精確位置有被傷害或騷擾的風險。

---

## 4. 頁面

### 玩家

| 路徑 | 內容 |
|---|---|
| `/login` | 登入 |
| `/map` | 地圖。已收藏的顯示頭像和精確位置，未收藏的顯示剪影和模糊區域 |
| `/capture` | 拍照、取得定位、上傳 |
| `/capture/[sightingId]/match` | 候選清單，選「是這隻」或「都不是」 |
| `/capture/[sightingId]/new` | 新增動物表單 |
| `/dex` | 圖鑑。彩色是已收藏，剪影是未收藏，可篩選貓狗 |
| `/animals/[id]` | 個體頁：照片、特徵、時間軸、目擊地圖、回報照片錯誤 |
| `/votes` | 等我投票的項目 |
| `/me` | 我的收藏、點數、徽章、待確認紀錄 |
| `/trap` | 誘捕首頁：附近借籠點地圖、我的誘捕任務、申請資格 |
| `/trap/learn` | 誘捕安全須知，第一次誘捕前必看 |
| `/trap/new` | 建立誘捕任務，可從動物個體頁或地圖進入 |
| `/trap/clinics` | 動物醫院地圖，標示合作或未合作 |
| `/trap/tasks/[id]` | 誘捕任務進度：領籠、放置、定時查看、送醫、放回、還籠 |
| `/leaderboard` | 排行榜：絕育榜、發現榜 |
| `/about`、`/privacy`、`/terms` | 關於、隱私權政策、使用條款 |

### 獸醫院

| 路徑 | 內容 |
|---|---|
| `/vet` | 今日預計送達與院內動物 |
| `/vet/cases/[id]` | 晶片掃描結果、手術結果、術後照片、可出院時間 |

### 借籠點

| 路徑 | 內容 |
|---|---|
| `/station` | 籠子庫存與狀態 |
| `/station/scan` | 掃籠子上的 QR Code，辦理借出或歸還 |

### 機構

| 路徑 | 內容 |
|---|---|
| `/org` | 總覽：動物數、近期目擊、新出現、絕育狀態分布 |
| `/org/animals` | 完整清單與篩選，可匯出 |
| `/org/animals/[id]` | 完整軌跡，可更新絕育狀態與晶片號碼 |
| `/org/review` | 待確認的比對與新動物 |
| `/org/trap` | 進行中任務、可能無人看守警示、待驗證的絕育證明 |
| `/org/trappers` | 暫停違規使用者的誘捕與排名資格 |
| `/org/partners` | 邀請與管理獸醫院、借籠點、籠子 |
| `/org/reports` | 絕育成果報表，可匯出給補助申請使用 |

### 管理員

| 路徑 | 內容 |
|---|---|
| `/admin/orgs` | 審核機構申請 |
| `/admin/merge` | 合併重複檔案、拆分錯誤檔案 |
| `/admin/reports` | 檢舉處理 |

---

## 5. 核心流程

### 5.1 拍照上傳

1. 玩家按下拍照，網頁同時取得手機定位和誤差範圍。
2. 沒有定位權限時，說明原因並讓玩家在地圖上點選，紀錄標為 `location_source = manual`。
3. 前端壓縮圖片，後端重新編碼並移除 EXIF。
4. AI 服務偵測圖片中的貓狗。
   - 沒偵測到：請玩家重拍，不建立目擊紀錄。
   - 偵測到多隻：讓玩家點選要記錄的那一隻。
   - 偵測到一隻：直接往下。
5. 裁切後產生特徵碼，依第 5.3.1 節「地點優先」的順序找出候選。
6. 有候選時進入比對頁，附近和全區都沒有同種類的動物時直接進入新增表單。

**判定順序【已定案】**：AI 初審 → 地點優先篩選 → AI 外觀比對 → 拍攝者人工判定 → 已收藏者審核 → 收藏成功。

### 5.2 狀態

目擊紀錄 `sightings.status`

| 狀態 | 意思 |
|---|---|
| `draft` | 已上傳，玩家還沒選 |
| `pending` | 已選，等人確認 |
| `confirmed` | 已確認屬於這隻動物 |
| `detached` | 被移出原本的檔案，等待重新比對 |
| `rejected` | 無效，例如不是真的動物或重複上傳 |

動物 `animals.status`

| 狀態 | 意思 |
|---|---|
| `provisional` | 剛新增，等待確認 |
| `active` | 正式檔案 |
| `merged` | 已併入另一隻，保留 `merged_into` |

### 5.3 比對頁

#### 5.3.1 候選順序：地點優先【已定案】

1. **AI 初審**：偵測模型確認照片裡真的有貓或狗，並判斷是哪一種。沒通過就不進入比對。
2. **附近的優先**：先找曾在這次拍攝地點附近被確認目擊過的同種動物。附近範圍：貓 500 公尺、狗 2 公里【已定案，M1 回測後用資料調整】。
3. **AI 比對**：附近的動物依外觀相似度排序，取前 5 隻。
4. **不足 5 隻時**，用附近範圍以外的同種動物依相似度補滿，畫面上標示「不常在這附近出現」。
5. 遠處的動物外觀分數高於附近所有候選時，也要放進清單，避免被移置或棄養的動物永遠認不出來。
6. 每隻候選顯示「附近曾出現」或「不常在這附近出現」標籤，但不顯示確切地點。

排序分數由兩部分組成：外觀相似度與是否在附近。兩者的權重與附近範圍，要在 M1 回測後用真實資料調整，不可憑感覺設定。

- 顯示最多 5 隻候選，每隻只顯示一張照片和毛色。
- 不顯示名字、位置、時間軸。
- 不把相似度寫成「準確率」，用「很像、有點像、不太像」表示。
- 最後一定有「都不是，這是新的」。
- 候選照片只在這次上傳有偵測到動物時提供，並限制每人每天的上傳次數，避免有人靠亂拍翻看圖鑑。

### 5.4 玩家選「是這隻」：兩階段人工判定【已定案】

不論 AI 相似度多高，都不會自動解鎖。

**第一階段：拍攝者判定**
拍攝者從候選中選「是這隻」。目擊紀錄變成 `pending`，畫面顯示「審核中」，剪影保持鎖定。

**第二階段：已收藏者審核**
系統把這張照片送給**已收藏這隻動物的使用者**審核。審核畫面並排顯示：新照片、這隻動物最近 3 張已確認照片、新照片與上次目擊的距離與時間差、AI 相似度等級。審核者選「是同一隻」「不是」「看不出來」。

**通過條件【已定案】**

- 至少 2 位已收藏者同意即通過。
- 已收藏者只有 1 位時，那 1 位同意即可。
- 有人選「不是」時，同意票必須多於不同意票；同票或不同意較多，轉給機構或管理員裁定。
- 「看不出來」不算同意也不算不同意。
- 拍攝者自己不能審自己的照片。
- **12 小時內沒有結果，轉給機構或管理員裁定。**
- 機構或管理員收到後也要在後台以「待裁定」排在最上面，避免再拖延。

**通過後**

1. 目擊變成 `confirmed`，照片正式加入這隻動物的紀錄與特徵比對。
2. 拍攝者建立收藏，剪影解鎖，播放解鎖動畫。
3. 拍攝者也成為這隻動物的審核者。
4. 拍攝者與同意的審核者各得點數，見第 5.7 節。

**未通過**

1. 目擊變成 `detached`，照片保留但不屬於這隻動物。
2. 拍攝者可以重新選其他候選，或改選「都不是，這是新的」。
3. 審核者寫的理由會顯示給拍攝者。

**審核通知**：在 App 內的「行動」頁和導覽列顯示待審數量，並寄 Email 摘要。不使用付費推播服務。

**防止互相灌票**：同一組使用者互相審核的比例異常高時，標示給管理員檢查。

**特徵衝突檢查**：下列情況要在審核畫面上用 `--ochre` 明顯提示審核者。

- 檔案顯示已剪耳，這次照片中兩耳清楚可見且都完整
- 檔案的性別已由機構確認，這次填的性別不同

反過來，以前沒剪耳、現在有剪耳不算衝突，可能是剛完成絕育，系統更新建議並通知機構確認。

**距離提醒**：這次地點離上次很遠時，不排除該候選，但通知機構留意是否被移置或棄養。距離門檻【待確認】。

### 5.5 玩家選「都不是」

1. 填寫新增表單，建立 `provisional` 動物。
2. 拍攝者可以馬上看到自己建立的這筆資料。
3. 符合任一條件就變成 `active`：
   - 機構或管理員確認
   - 另一位使用者拍到同一隻，經第 5.4 節兩階段判定通過
4. 變成 `active` 後，拍攝者可以提名名字。
5. 如果附近有外觀非常相似的候選，但玩家仍選「都不是」，標記為疑似重複，優先送機構審核。
6. `provisional` 動物會參與比對，但不會出現在其他玩家的圖鑑和地圖。

### 5.5.1 圖鑑顯示範圍【已定案】

圖鑑只顯示「已收藏的全部動物」加上「目前位置 15 公里內的未收藏動物」，不顯示全台的剪影。沒有定位權限時，以最近一次拍照地點為中心。

### 5.6 投票

用在兩件事：第 5.4 節的已收藏者審核，以及移出放錯的照片。兩者使用同一套資格規則。

- 投票資格【已定案】：收藏過這隻動物的人
- 上傳該照片的人不能投自己的照片，但可以自己撤回
- 移出照片：至少 3 票，且同意比例達三分之二以上【待確認】
- 有資格的人不到 3 位，或 7 天內沒有結果，轉給機構或管理員處理
- 機構或管理員可以直接裁定，要留下紀錄

**移出照片的處理**

1. 照片不刪除，目擊紀錄變成 `detached`，`animal_id` 清空。
2. 對應的特徵碼不再參與原本動物的比對。
3. 重新產生候選，讓上傳者或機構重新歸類。
4. 如果上傳者對這隻動物沒有其他已確認的目擊，收藏要收回，重新變成剪影。
5. 可以復原，所有動作寫入 `audit_logs`。

### 5.7 點數

- 新動物和舊動物的點數相同，避免有人把舊的報成新的。
- 確認後才發點數。被移出或拒絕時收回。
- 同一人對同一隻動物，每天只計一次。
- 補拍看得清楚耳朵的照片、完成投票也有點數。
- 點數數值是遊戲設定，放在 `config`。點數只顯示在個人頁，排行榜依第 5.9 節的數量排名，不看點數。

### 5.8 誘捕絕育循環（已由第 18 節取代，以下保留供參考）

**原則**：任何註冊使用者都可以誘捕流浪貓狗，自費帶到任何寵物醫院絕育，再放回原地。系統負責引導、記錄和驗證，讓結果寫回那隻動物的檔案。

**開始前**：第一次誘捕前，必須看完 `/trap/learn` 的安全須知並勾選同意，約 5 分鐘，只需一次。內容：不可徒手抓、籠子要有人看守、請醫院掃晶片、哺乳期與幼崽、狗的咬傷風險、放回原地、遇到受傷或有攻擊性的動物改通報 1959。不需要機構核准。

**誘捕籠來源**：自備，或向動保處、協會、合作借籠點借用。系統地圖列出借籠點，但不強制。

**醫院**：使用者可以選任何寵物醫院。醫院清單來自公開的動物醫院資料，標示「未合作」。之後談到合作的醫院標示「合作醫院」，可以在系統內直接確認手術結果。

**任務狀態** `trap_tasks.status`

| 狀態 | 意思 | 誰推進 |
|---|---|---|
| `planned` | 建立任務，選定目標動物或區域 | 誘捕員 |
| `set` | 籠子已放置，記錄 GPS | 誘捕員 |
| `trapped` | 誘捕成功，拍籠內照片 | 誘捕員 |
| `at_vet` | 已送醫，選擇醫院 | 誘捕員 |
| `chip_found` | 醫院掃到晶片，停止手術，改走走失寵物流程 | 誘捕員或合作醫院 |
| `neutered` | 完成絕育，上傳證明 | 誘捕員或合作醫院 |
| `already_neutered` | 醫院檢查後發現已絕育 | 誘捕員或合作醫院 |
| `vet_declined` | 醫生判斷不宜手術 | 誘捕員或合作醫院 |
| `released` | 已放回，記錄 GPS | 誘捕員 |
| `cancelled` | 取消，例如沒抓到 | 誘捕員 |

**每個步驟的規則**

1. **誘捕成功**時，系統用籠內照片做比對，確認是哪一隻。沒有檔案就建立新動物。
2. **看守**：放置後每 60 分鐘【待確認】提醒回報。超過 6 小時沒有回報，任務標示「可能無人看守」，在監督後台顯示。
3. **晶片**：送醫時必須勾選「已請醫院掃描晶片」並選擇結果，才能往下。有晶片就不手術，系統引導聯絡動保處，誘捕員照樣得分，因為幫走失寵物找到家。
4. **絕育證明**：必須上傳三樣
   - 醫院收據或病歷照片，需看得到醫院名稱、日期、手術項目
   - 術後照片，看得到剪耳
   - 醫院名稱從清單選擇
5. **放回**的位置必須在誘捕地點 200 公尺內【待確認】，超過要填原因並通知機構，避免動物被移到別處棄置。
6. 放回後，下一次有人拍到這隻，時間軸顯示「絕育後第 N 天再次被目擊」。

**驗證**：自行上傳的結果先是「待驗證」，符合任一條件就變成「已驗證」：

- 合作醫院在系統內確認
- 機構審核證明照片
- 放回後 60 天內，有其他使用者拍到同一隻，且照片中剪耳位置與紀錄一致

驗證後系統自動更新動物檔案：`neuter_status = confirmed_neutered`、剪耳、性別與 `sex_verified`、晶片號碼。術後照片新增一筆 `kind = clinical` 目擊，不算入目擊範圍。

驗證前檔案顯示「已回報絕育，待驗證」，不計入區域絕育率。

**防假冒**：收據照片做重複比對，同一張收據不能用兩次。同一隻動物不能被兩個任務重複計算絕育。被檢舉造假且查證屬實，取消該使用者的排名資格。

**補助**：系統不處理金錢。使用者可匯出自己的證明資料，自行向居住縣市申請絕育補助；各縣市規定不同，頁面只提供連結，不保證符合資格。

### 5.9 排行榜（已由第 18.8 節取代）

兩個榜，分開排名：

| 榜單 | 計算 |
|---|---|
| **絕育榜** | 已驗證的絕育數，加上 `chip_found` 與 `already_neutered` 的完成任務 |
| **發現榜** | 由自己建立、且已變成 `active` 的動物數 |

- 分本月與全部時間，可依縣市篩選。
- 只計已驗證或已確認的紀錄。待驗證的數字只顯示在自己的個人頁。
- 被移出、拒絕、合併成別隻的動物，從發現榜扣回。
- 只顯示暱稱、數字、徽章，不顯示位置。使用者可以選擇不上榜。
- 徽章：第一次發現、發現 10 隻、第一次絕育、絕育 5 隻、絕育後追蹤者。

---

## 6. 新增動物表單

AI 能預填的先預填，玩家可以修改。所有選項都有「不確定」。

| 欄位 | 選項 | 來源 | 必填 |
|---|---|---|---|
| 種類 | 狗、貓 | AI | 是 |
| 照片 | 圖片 | 玩家 | 是 |
| 時間、位置 | 自動 | 手機 | 是 |
| 主要毛色 | 黑、白、黃、棕、灰、虎斑、三花、玳瑁、其他、不確定 | 玩家 | 是 |
| 花紋 | 單色、雙色、虎斑、斑點、其他、不確定 | 玩家 | 否 |
| 體型 | 小、中、大、不確定 | 玩家 | 否 |
| 耳型 | 立耳、垂耳、半立、不確定 | 玩家 | 否 |
| 尾巴 | 長、短、捲、缺尾、不確定 | 玩家 | 否 |
| 剪耳 | 左耳、右耳、沒有剪、看不清楚 | 玩家 | 是 |
| 性別 | 公、母、不確定 | 玩家 | 否 |
| 明顯特徵 | 文字，例如疤痕、缺肢 | 玩家 | 否 |
| 項圈 | 有、沒有、不確定 | 玩家 | 否 |
| 當下狀態 | 受傷、疑似懷孕、帶幼崽，可複選 | 玩家 | 否 |
| 同行數量 | 數字 | 玩家 | 否 |

**剪耳的使用方式**

- 台灣常見做法是公的剪左耳、母的剪右耳，但各單位可能不同。系統只用來「建議」性別，不自動填入。
- 沒有剪耳不等於沒有絕育。畫面用「可能未絕育」，只有機構能標成「已確認未絕育」或「已確認絕育」。

**固定特徵和當下狀態要分開存**
毛色、耳型、尾巴存在動物檔案。受傷、懷孕、同行數量存在每一次目擊。剪耳兩邊都存，才能看出什麼時候改變。

---

## 7. AI 辨識

### 7.1 運作方式

辨識分成兩個模型，不需要為每隻新動物重新訓練。

1. **偵測模型**找出照片中的動物，判斷是貓還是狗，並裁切。
2. **特徵模型**把裁切後的圖變成一串數字，稱為特徵碼。同一隻動物的特徵碼會比較接近。
3. 依第 5.3.1 節，先篩出拍攝地點附近出現過的同種動物，再用餘弦相似度排序，取最像的 5 隻。
4. 拍攝者選擇後，由已收藏者審核，見第 5.4 節。

**AI 的角色只有兩個**：初審照片有沒有貓狗，以及幫忙排出候選順序。**確認是不是同一隻一定由人決定。**

**`T_high` 的新用途**：不再用來自動解鎖。改成在審核畫面顯示「AI 認為很像」的門檻，以及判斷疑似重複。

**GitHub 模型說明**：第 7.2 節的 BIFOR 是辨認「哪一隻狗」的模型，不負責分辨貓狗。分辨貓狗由偵測模型負責。

認識新動物的方式是把牠的特徵碼存進資料庫。

### 7.2 模型選擇

| 用途 | 模型 | 說明 |
|---|---|---|
| 偵測 | `hustvl/yolos-tiny` | 使用 COCO 類別中的 cat 和 dog。實作前確認授權 |
| 特徵，主要 | `open-noodle/pet-recognition-large` | 支援貓狗，輸入 224x224，輸出 512 維，Apache-2.0。模型頁提到有 small、base、large 三種大小 |
| 特徵，對照一 | 未微調的 DINOv2 | 用來看專用模型有沒有比較好 |
| 特徵，對照二 | BIFOR（GitHub `eugeniodias5/BIFOR`） | 專門做狗。程式是 MIT 授權，GitHub 頁面沒有寫明權重的授權 |

**為什麼不用 BIFOR 當主要模型**：它是為狗設計的，頁面沒有提到支援貓，也不負責分辨貓狗。它在狗的回測中當對照組。

**實作必須用的就是這個模型。** 2026-12-29 檢查發現程式用的是 CLIP ViT-B/32，要換成 pet-recognition-large，並重算所有特徵碼。CLIP 只能在回測裡當對照組。

**主要模型的預處理**：用偵測框裁切整隻動物，四邊各往外擴 10%，補成正方形（補邊，不可拉伸變形），縮放到 224x224，用 ImageNet 的平均值 `[0.485, 0.456, 0.406]` 和標準差 `[0.229, 0.224, 0.225]` 正規化。輸出已做 L2 正規化，直接用內積比較。

**翻轉增強**：原圖和水平翻轉各算一次特徵碼，各自正規化後取平均，再正規化一次。每筆特徵碼記錄 `embedding_version`，例如 `pet-large-crop-flip-v1`，不同版本不能互相比較，換版本時用 backfill 腳本全部重算。

**注意**：模型頁公布的狗全身照第一名猜中率是 0.672，貓是 0.915。測試條件和我們不同，不能當成本系統的準確率，但表示狗比較難，更需要人工確認。

如果 large 在主機上太慢或記憶體不足，換成較小的版本，並重新跑回測和重新產生所有特徵碼。

### 7.3 一隻動物有多張照片時

每隻動物存多張特徵碼，放在 `animal_embeddings` 表。只有審核通過的照片才寫入，照片被刪除或判錯時同步刪除。每隻最多保留 20 筆，超過時刪除品質分數最低的。這張表開 RLS，前端不能讀，只有伺服器端用 service role 存取。

新照片和候選動物的每一筆特徵碼都比，再彙整成該動物的分數，有兩種方式可切換：

- `max`：取最高分
- `top3_mean`：取前 3 高的平均，不到 3 筆就全部平均

預設用哪一種，由回測結果決定。

### 7.3.1 品質檢查

照片在存進 Storage 之前先檢查，不合格就不存，請使用者重拍。所有門檻都寫在設定檔，下表數值是暫定值，要用回測和實際資料校正。每次上傳都要記錄這三個數值，不管有沒有通過。

| 代碼 | 條件 | 暫定門檻 |
|---|---|---|
| `no_animal` | 沒偵測到貓狗 | 無 |
| `low_confidence` | 偵測信心太低 | < 0.5 |
| `too_small` | 框的短邊太短 | < 96 px |
| `too_blurry` | 裁切後 Laplacian 變異數太低 | < 60 |

畫面裡有多隻動物時，維持讓使用者選要上傳哪一隻，不直接擋下。

### 7.3.2 用表單資料調整排序

原則是只降分、不排除，避免使用者填錯時，正確的動物永遠進不了前 5 名。唯一直接排除的是物種不同。

| 欄位 | 什麼情況算衝突 | 暫定降分 |
|---|---|---|
| 性別 | 兩邊都有填，而且不同 | 0.05 |
| 毛色 | 兩邊都有填，而且不同 | 0.05，相近顏色 0.02 |
| 剪耳 | 紀錄是已剪耳，新照片填未剪耳 | 0.05 |

紀錄未剪耳、新照片已剪耳不算衝突，因為動物可能剛做完絕育。任一邊沒填或填不確定就不影響分數。最終分數是彙整後的相似度減去降分，候選卡片要顯示哪些欄位有衝突。

地點篩選用實際距離判斷，不用經緯度方框。

### 7.4 回測

**資料**

| 資料集 | 用途 | 注意 |
|---|---|---|
| Sibetan | 狗，主要考題。59 隻、1,755 張，自動相機 | CC BY 4.0，要註明出處。主要模型的頁面列出的訓練資料中沒有它 |
| MPDD | 狗，第二份考題。192 隻、1,657 張 | 授權待確認 |
| Cat Individual Images | 貓。518 隻、13,536 張，多數在台北和新北收容所拍攝 | 主要模型用它訓練過，只能用它保留的測試身分。拿不到名單時，分數要註明可能偏高 |
| HelloStreetCat Individuals | 貓，替代考題。69 隻、2,796 張，餵食站鏡頭 | 授權待確認 |

**步驟**

1. 把動物分成兩組：調整組和測試組，同一隻動物不能同時在兩組。
2. 每組中再留一部分動物當「陌生動物」，不放進資料庫。
3. 其餘動物的照片依時間或拍攝段落分成「已認識」和「考題」。同一段影片的畫面不能兩邊都有。先檢查資料集的檔名和標註檔有沒有時間或段落資訊。
4. 用調整組決定 `T_high`。
5. 用測試組報告結果，之後不再改門檻。

**報告項目**

- 第一名猜中率
- 前 5 名猜中率
- 陌生動物被誤認成舊動物的比例
- 達到 `T_high`、會顯示「AI 認為很像」的比例
- 貓和狗分開報告
- 測試的動物數與照片數

**選擇 `T_high`**：在調整組中，選擇讓「AI 認為很像」的錯誤率不超過目標值的最低門檻。目標錯誤率【待確認，預設 5%】。貓和狗各有自己的門檻。

BIFOR 論文的 82.7% 是它自己的測試方式。要先用它的程式重現，才能和我們的結果放在一起比較。

**產出**：`ai/eval/results.json` 和一份圖表，前端與提案都從這個檔案讀取數字。

---

## 8. 位置與目擊範圍

### 8.1 模糊區域

- 後端把座標對齊到固定網格，經緯度各 0.005 度，在台灣大約是 550 乘 500 公尺。
- 使用固定網格，不要每次隨機偏移。隨機偏移可以靠多次查詢平均出真實位置。
- 未收藏動物的精確座標不能傳到前端，也不能藏在 API 回應中。

### 8.2 個體目擊地圖

- 每筆已確認目擊是一個點，依時間連成軌跡。
- 不同位置少於 3 個時只顯示點，因為畫不出範圍。3 個以上才畫最小外框。
- 顯示名稱用「目擊範圍」，不要寫「棲息地」。沒有人拍到不代表牠不在那裡。
- 顯示最後出現時間、目擊次數、常出現時段。

### 8.3 機構的區域統計

- 區域內已確認動物數，貓狗分開
- 最近 30 天新出現的動物
- 絕育狀態：已確認絕育、已確認未絕育、可能未絕育、未知
- 同一區的回報人數和目擊次數，讓機構判斷資料是否足夠

**絕育率的算法**

```
已知狀態的絕育率 = 已確認絕育 / (已確認絕育 + 已確認未絕育)
```

畫面必須同時顯示狀態未知的數量，並註明只代表有紀錄的動物，不能當成整個族群的絕育率。母犬、母貓另外計算。

**待關注清單**：不使用自訂分數，只提供篩選：母的、可能未絕育、疑似懷孕、帶幼崽、新出現、受傷。由機構自己決定處理順序。

---

## 9. 技術架構【已定案】

```
手機瀏覽器
   |
Next.js（App Router、TypeScript）
   |-- Supabase Auth       登入
   |-- Supabase Postgres   資料與 pgvector 向量比對
   |-- Supabase Storage    照片，私有
   |
Python FastAPI AI 服務     偵測、裁切、產生特徵碼
```

**部署【已定案】**

| 部分 | 位置 |
|---|---|
| Next.js | Vercel |
| 登入、資料庫、照片、向量比對 | Supabase |
| AI 服務 | GCP VM（`langji-ai` 專案，`langji-ai-server`，`asia-east1`，IP `35.201.193.20`），用 Docker 執行 |

- 不使用 Firebase，功能和 Supabase 重疊。

**費用原則【已定案】：MVP 階段不使用任何付費服務。**

| 項目 | 免費做法 |
|---|---|
| 網址 | 使用 Vercel 提供的免費網址 `*.vercel.app`，之後再決定是否買網域 |
| 網頁 | Vercel 免費方案 |
| 資料庫、登入、照片 | Supabase 免費方案，注意容量上限與閒置暫停規則 |
| 地圖 | MapLibre GL，底圖用不需金鑰的免費圖磚，例如 OpenFreeMap，並顯示 OpenStreetMap 出處 |
| 導航 | 連結到 Apple 地圖與 Google 地圖的網址，不使用付費地圖 API |
| AI 服務 | GCP 免費額度；偵測模型本機執行，embedding 用 Vertex AI multimodalembedding@001 |
| 錯誤監控 | Sentry 免費方案 |
| 備份 | 每日用 GitHub Actions 匯出資料庫，存到私有位置 |

- 不使用 Apple MapKit JS、Google Maps JavaScript API 等需要付費帳號或信用卡計費的服務。
- 需要新增任何外部服務前，先確認是否免費，並問使用者。
- **正式上線後 EC2 全天開機**，設定開機自動啟動服務與健康檢查。AI 服務離線時，照片先存起來，網頁顯示「辨識服務暫停中，恢復後會自動比對」，不能整頁壞掉。
- EC2 對外只開 HTTPS，服務用密鑰驗證。SSH 只允許開發者的 IP。
- M1 回測在開發者自己的電腦執行，不需要 EC2。

- 地圖：MapLibre GL 或 Leaflet，圖磚來源要符合使用條款並顯示出處
- AI 服務只接受 Next.js 後端呼叫，用密鑰驗證
- 目擊範圍計算可用 Turf.js

### 環境【已定案】

| 環境 | 用途 | 網址 | 資料 |
|---|---|---|---|
| 開發 | 本機開發 | localhost | Supabase 開發專案，可用示意資料 |
| 預覽 | 每個 PR 自動部署 | Vercel 預覽網址 | Supabase 開發專案 |
| 正式 | 公開服務 | Vercel 免費網址 | Supabase **正式專案**，不放示意資料 |

- Supabase MCP 只能連開發專案，**永遠不連正式專案**。
- 正式資料庫的變更一律透過 `supabase/migrations` 檔案，經 GitHub Actions 套用，不手動在後台改。
- 合併到 `main` 才部署到正式環境。

### 上線前必須完成

1. HTTPS，Vercel 免費網址與 AI 服務都是
2. 隱私權政策與使用條款頁面，依台灣個資法說明收集哪些資料、用途、保存期間、如何刪除
3. 註冊時同意條款，並說明照片位置會被記錄
4. 使用者可以自行刪除帳號，刪除後目擊紀錄保留但改成匿名
5. **照片自動模糊人臉與車牌**，在 AI 服務處理，原圖只給機構與管理員看
6. 上傳、投票、申請、登入都有頻率限制
7. 錯誤監控，例如 Sentry，和服務上線監測
8. 資料庫備份：確認 Supabase 方案的備份方式，若方案沒有自動備份，每日排程匯出
9. 檢舉處理流程與管理員通知
10. 正式環境的密鑰全部重新產生，不沿用開發用的

### 專案結構

```
/web            Next.js
/ai             FastAPI
/ai/eval        回測程式與結果
/supabase       migrations 與 seed
/.github        CI 與部署流程
/docs/SPEC.md   本文件
```

### 安全做法

1. 所有資料表開啟 RLS，前端不直接讀取資料表。
2. 前端一律呼叫 Next.js 後端，後端依角色和收藏狀態決定回傳欄位。
3. 照片存放在私有 bucket，只發短效簽名網址。
4. Supabase service role key 和 AI 密鑰只放在伺服器環境變數，不進 Git。
5. 未收藏動物的 API 回應只有代號、種類和模糊區域。

---

## 10. 資料表

```sql
create extension if not exists vector;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  role text not null default 'player'
    check (role in ('player','org','vet','station','admin')),
  partner_id uuid,
  show_on_leaderboard boolean not null default true,
  deleted_at timestamptz,
  org_id uuid references organizations(id),
  created_at timestamptz not null default now()
);

create table animals (
  id uuid primary key default gen_random_uuid(),
  species text not null check (species in ('dog','cat')),
  name text,
  status text not null default 'provisional'
    check (status in ('provisional','active','merged')),
  merged_into uuid references animals(id),
  coat_color text not null default 'unknown',
  coat_pattern text not null default 'unknown',
  body_size text not null default 'unknown',
  ear_shape text not null default 'unknown',
  tail text not null default 'unknown',
  marks text,
  sex text not null default 'unknown'
    check (sex in ('male','female','unknown')),
  sex_verified boolean not null default false,
  ear_notch text not null default 'unclear'
    check (ear_notch in ('left','right','none','unclear')),
  neuter_status text not null default 'unknown'
    check (neuter_status in
      ('confirmed_neutered','confirmed_intact','possibly_intact','unknown')),
  microchip text,
  is_protected boolean not null default false,
  suspected_duplicate boolean not null default false,
  is_demo boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table sightings (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'field'
    check (kind in ('field','clinical','release')),
  animal_id uuid references animals(id),
  user_id uuid references profiles(id) on delete set null,
  status text not null default 'draft'
    check (status in ('draft','pending','confirmed','detached','rejected')),
  species text not null check (species in ('dog','cat')),
  photo_path text not null,
  crop_path text not null,
  lat double precision not null,
  lng double precision not null,
  accuracy_m double precision,
  location_source text not null
    check (location_source in ('gps','manual')),
  taken_at timestamptz not null,
  similarity real,
  ear_notch text not null default 'unclear'
    check (ear_notch in ('left','right','none','unclear')),
  collar text not null default 'unknown',
  conditions text[] not null default '{}',
  companions int,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table embeddings (
  sighting_id uuid references sightings(id) on delete cascade,
  model_version text not null,
  embedding vector(512) not null,
  primary key (sighting_id, model_version)
);

create table match_candidates (
  sighting_id uuid references sightings(id) on delete cascade,
  animal_id uuid references animals(id) on delete cascade,
  rank int not null,
  similarity real not null,
  primary key (sighting_id, animal_id)
);

create table collections (
  user_id uuid references profiles(id) on delete cascade,
  animal_id uuid references animals(id) on delete cascade,
  first_sighting_id uuid references sightings(id),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, animal_id)
);

create table vote_cases (
  id uuid primary key default gen_random_uuid(),
  sighting_id uuid not null references sightings(id) on delete cascade,
  animal_id uuid not null references animals(id),
  kind text not null check (kind in ('confirm_match','detach')),
  status text not null default 'open'
    check (status in ('open','passed','failed','escalated')),
  opened_by uuid references profiles(id) on delete set null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table votes (
  case_id uuid references vote_cases(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  agree boolean not null,
  created_at timestamptz not null default now(),
  primary key (case_id, user_id)
);

create table points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  sighting_id uuid references sightings(id) on delete set null,
  reason text not null,
  points int not null,
  created_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles(id) on delete set null,
  target_type text not null
    check (target_type in ('name','photo','user','animal')),
  target_id uuid not null,
  reason text not null,
  status text not null default 'open'
    check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table partners (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  type text not null check (type in ('vet','station')),
  name text not null,
  address text,
  lat double precision,
  lng double precision,
  phone text,
  opening_hours text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table service_areas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text not null,
  geojson jsonb not null,
  trapping_open boolean not null default false
);

create table cages (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  station_id uuid not null references partners(id),
  size text not null default 'cat' check (size in ('cat','dog')),
  status text not null default 'available'
    check (status in ('available','lent','maintenance','lost')),
  created_at timestamptz not null default now()
);

create table clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  lat double precision,
  lng double precision,
  phone text,
  source text not null,
  partner_id uuid references partners(id),
  created_at timestamptz not null default now()
);

create table trapper_status (
  user_id uuid primary key references profiles(id) on delete cascade,
  safety_ack_at timestamptz,
  suspended boolean not null default false,
  suspended_reason text
);

create table trap_tasks (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid references animals(id),
  trapper_id uuid not null references profiles(id),
  clinic_id uuid references clinics(id),
  cage_id uuid references cages(id),
  status text not null default 'planned',
  verification text not null default 'none'
    check (verification in ('none','pending','verified','rejected')),
  verified_by text check (verified_by in ('clinic','org','resighting')),
  receipt_path text,
  receipt_hash text unique,
  postop_path text,
  set_lat double precision,
  set_lng double precision,
  set_at timestamptz,
  last_check_at timestamptz,
  chip_result text check (chip_result in ('none','found')),
  chip_number text,
  vet_outcome text check (vet_outcome in
    ('neutered','already_neutered','declined','chip_found')),
  vet_note text,
  release_lat double precision,
  release_lng double precision,
  released_at timestamptz,
  cage_out_at timestamptz,
  cage_returned_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table trap_events (
  id bigint generated always as identity primary key,
  task_id uuid not null references trap_tasks(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  from_status text,
  to_status text not null,
  photo_path text,
  lat double precision,
  lng double precision,
  note text,
  created_at timestamptz not null default now()
);

create table badges (
  user_id uuid references profiles(id) on delete cascade,
  badge text not null,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge)
);

create table trap_interest (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
```

如果換成輸出維度不是 512 的模型，`vector(512)` 也要跟著改。

### 向量比對查詢

```sql
select s.animal_id,
       max(1 - (e.embedding <=> :query_embedding)) as similarity
from embeddings e
join sightings s on s.id = e.sighting_id
join animals a on a.id = s.animal_id
where s.status = 'confirmed'
  and a.status in ('provisional','active')
  and a.species = :species
  and e.model_version = :model_version
group by s.animal_id
order by similarity desc
limit 5;
```

建立新動物時，第一筆目擊直接設為 `confirmed` 並連到該動物，動物本身維持 `provisional`，這樣下一次才比對得到。

比對查詢要加上 `s.kind = 'field'`，醫院與放回的照片也可以加入比對，但不用於目擊範圍。上線後資料量變大時，在 `embeddings.embedding` 建立 HNSW 索引，並確認查詢計畫有用到。

---

## 11. API

| 方法 | 路徑 | 說明 |
|---|---|---|
| POST | `/api/sightings` | 上傳照片與位置，回傳偵測結果與候選 |
| POST | `/api/sightings/:id/match` | 選擇候選動物 |
| POST | `/api/sightings/:id/new-animal` | 建立新動物 |
| POST | `/api/sightings/:id/detach-request` | 提出照片放錯 |
| GET | `/api/dex` | 圖鑑，未收藏的只回傳剪影資料 |
| GET | `/api/map` | 地圖範圍內的動物，依權限處理位置 |
| GET | `/api/animals/:id` | 個體資料，未收藏時回傳 403 |
| POST | `/api/animals/:id/name` | 命名 |
| GET | `/api/votes` | 我可以投的項目 |
| POST | `/api/votes/:caseId` | 投票 |
| POST | `/api/reports` | 檢舉 |
| GET | `/api/org/stats` | 區域統計 |
| GET | `/api/org/export` | 匯出 CSV |
| PATCH | `/api/org/animals/:id` | 更新絕育、晶片、保護狀態 |
| POST | `/api/org/review/:sightingId` | 直接裁定 |
| POST | `/api/admin/merge` | 合併動物 |
| GET | `/api/trap/stations` | 附近借籠點 |
| GET | `/api/trap/clinics` | 附近動物醫院 |
| POST | `/api/trap/safety-ack` | 完成安全須知 |
| POST | `/api/trap/tasks` | 建立誘捕任務 |
| POST | `/api/org/trap/:id/verify` | 機構驗證絕育證明 |
| POST | `/api/trap/tasks/:id/advance` | 推進狀態，附照片與 GPS，後端檢查角色與前一狀態 |
| POST | `/api/trap/tasks/:id/check-in` | 看守回報 |
| POST | `/api/station/scan` | 借籠點掃 QR Code 借出或歸還 |
| POST | `/api/vet/cases/:id` | 獸醫院填寫晶片與手術結果 |
| GET | `/api/leaderboard` | 榜單 |
| GET | `/api/org/trap-report` | 補助用報表匯出 |
| DELETE | `/api/me` | 刪除帳號 |

狀態推進一律在後端以單一函式檢查「誰可以把哪個狀態推到哪個狀態」，不可以讓前端直接改 `status`。

**AI 服務**

| 方法 | 路徑 | 輸入 | 輸出 |
|---|---|---|---|
| POST | `/detect` | 圖片 | 每隻動物的種類、信心值、外框 |
| POST | `/embed` | 圖片與外框 | 裁切圖、512 維特徵碼、`model_version` |
| POST | `/redact` | 圖片 | 模糊人臉與車牌後的圖片 |
| GET | `/health` | 無 | 模型是否載入完成 |

### 未收藏動物的回應範例

```json
{
  "id": "9f2c0b1e-0000-4000-8000-000000000000",
  "species": "dog",
  "locked": true,
  "area": { "lat": 24.9875, "lng": 121.5775, "cellDeg": 0.005 }
}
```

---

## 12. 里程碑與驗收

| 日期 | 工作 | 驗收 |
|---|---|---|
| 12/22 | M0 設計系統與上線骨架 | 已完成，CI 移到 12/30 |
| 12/23 | 上傳與審核收尾 | EXIF 真正移除並有測試；真正的裁切圖；手動選地點；審核 12 小時轉管理員；審核通過與失敗後的狀態、收藏、點數、audit_logs |
| 12/24 | M1 回測、AI 上 EC2、解鎖動畫 | `results.json` 產出；正式網址拍照可走完審核；解鎖動畫依 16.7 |
| 12/25 | 誘捕流程上半 | `/trap/learn`、`/trap/new`、`/trap/tasks/[id]`、狀態推進、看守回報與提醒 |
| 12/26 | 誘捕流程下半 | 晶片、收據與術後照片上傳、收據重複檢查、驗證、放回距離檢查、60 天再目擊驗證、動物醫院地圖、排行榜串接 |
| 12/27 | 監督後台 | 左側導覽、`/org/review`、`/org/trap`、`/org/trappers`、`/org/reports`、CSV 匯出 |
| 12/28 | 管理員與夥伴介面 | `/admin/*`、`/station/*`、`/vet/*`、`/org/partners` |
| 12/29 | 帳號與防濫用 | 移出照片完整流程、刪除帳號、頻率限制、檢舉流程、註冊同意勾選 |
| 12/30 | M7 上線檢查 | 人臉車牌模糊、Sentry、CI、每日備份、密鑰重新產生、12 項安全測試全部通過 |
| 12/31 | 緩衝 | 只修錯 |
| 1/1 到 1/2 | M8 公開試用 | 關閉 `SHOW_DEMO` 測試；隊友與至少 3 位外部使用者完成流程；只修錯 |
| 1/3 | 錄影片 | 使用正式網址，3 分鐘內 |
| 1/4 | 完成簡報 | 使用官方模板，放入回測數字 |
| 1/5 | 上傳交件 | 提早一天交 |
| 1/6 | 緩衝 | 截止 17:00 |

### 當前進度（截至 2027-01-02）

**AI 服務（GCP `langji-ai-server`）**
- 偵測模型：`hustvl/yolos-tiny`，COCO label ID 已修正（cat=17, dog=18），`96bd5df3`
- Embedding 模型：Vertex AI `multimodalembedding@001`（512-dim）
- 狀態：`status: ok`，偵測與 embedding 均正常
- 遺留待辦：`animal_embeddings` backfill（舊版本 `pet-large-crop-flip-v1` 與新版本不相容）

**Web（Vercel）**
- 效能改善（`2f3cd7ea`）：`/api/me` 7 個循序 DB 查詢改 Promise.all；6 個 GET API 加 HTTP Cache-Control；`warmCache` 加入 `/api/trap/clinics`；機構角色登入後自動 `warmOrgCache`
- 拍照上傳（`75594d10`）：無 EXIF GPS 時不再靜默填入瀏覽器當前位置，改顯示警告讓使用者手動選；`LocationPickerModal` 改以已知座標為初始中心

**週一（1/3）前需確認**
- 端到端流程：上傳貓狗照片 → AI 偵測 → 比對候選 → 確認
- 機構後台 Demo 流程可跑完
- Vercel 部署狀態正常

**示意資料【已定案】**：示意資料可以放在正式環境，方便錄影與展示，但必須 `is_demo = true` 並在畫面上標示。M8 公開試用前加入設定 `SHOW_DEMO`，關閉後一般使用者看不到示意資料，排行榜與統計也不計入。

**正式網址在 M7 上線檢查通過前不對外公開**，只給隊友與測試者。

**範圍【已定案】**：M0 到 M8 全部要做，不可自行刪減功能。進度落後時先回報使用者，由使用者決定怎麼調整。

**每個里程碑結束時都要部署到正式網址**，主要流程都要能跑。不要等到最後才第一次上線。1/3 起只修錯，不加新功能。

**時程風險**：這是一個人開發的完整系統，每天的量都很滿。每個里程碑結束時，回報實際花費時間與剩餘風險。

**1/6 要交的東西**：線上報名資料、使用官方「初賽提案模板」的簡報 PDF、3 分鐘 Demo 影片連結。初賽頁面沒有要求可運作的原型，完整 Demo 是我們自己的目標。決賽 Demo Day 是 2027-02-17。

**分工【已定案】**：隊伍 2 人，只有 1 人寫程式。Claude Code 要優先用現成元件和簡單做法，不要引入需要額外維護的服務。隊友負責報名、訪談、拍照與標註、測試、簡報和影片。

### 已實作並納入規格的決定

- 新動物表單：主要毛色、剪耳必填，預設空白不可送出；另有花紋、體型欄位
- 體型值固定為「小、中、大、不確定」，資料庫用一組固定值，不可混用中英文
- 底部導覽使用 `<Link prefetch>`，並避免蓋住頁面內容
- 前端資料快取：client-side in-memory + HTTP Cache-Control private SWR；切換頁籤不重複呼叫
- 支援加入主畫面，全螢幕顯示
- 大頭貼可圓形裁切
- 機構申請使用 `org_applications` 資料表，由管理員核准
- 監督後台在電腦上必須是左側導覽列，不使用玩家的底部導覽
- 拍照上傳支援從相簿選取舊照片（Q4 更新）：玩家與機構均可，優先讀 EXIF GPS；無 EXIF GPS 時強制手動選地點，不自動帶入當前 GPS
- 機構後台 mobile nav 在底部（與玩家介面一致）
- AI 服務偵測 threshold 可透過 `DETECT_THRESHOLD` 環境變數調整，預設 0.5

### 必過的安全測試

1. 玩家呼叫未收藏動物的 API，拿不到名字、照片、特徵和精確座標。
2. 玩家不能把自己的角色改成機構或管理員。
3. 未收藏動物的照片網址不能直接開啟。
4. 沒收藏過的人不能投票，同一人不能重複投票。
5. 設為受保護的動物，玩家只看得到模糊區域。
6. 上傳後的照片沒有 EXIF 位置資料。
7. 誘捕員自行回報的絕育，在驗證前不計入排行榜與區域絕育率。
8. 同一張收據不能用兩次，同一隻動物不會被重複計算絕育。
9. 沒看完安全須知、或被暫停的帳號不能建立誘捕任務。
10. 受保護動物不能被建立誘捕任務。
11. 刪除帳號後，個人資料清除，目擊紀錄改為匿名。
12. 公開顯示的照片已模糊人臉與車牌。

### Demo 流程

1. 地圖上有幾個剪影。
2. 拍到一隻舊狗，系統先列出附近出現過的候選，拍攝者選擇後顯示「審核中」；兩位已收藏者在自己手機上審核同意後，剪影變成彩色，跳出歷史和軌跡。
3. 拍到一隻新的，填表並標記剪耳狀態。
4. 有一張照片放錯，三人投票後移出。
5. 切換到監督後台，看到同一隻的完整軌跡與可能未絕育清單。
6. 使用者對一隻可能未絕育的貓建立誘捕任務，放籠、抓到、送醫、掃晶片、上傳收據與術後照片、放回原地。
7. 驗證後那隻貓的檔案變成已絕育，區域絕育率更新，使用者登上絕育榜。
8. 顯示回測結果，註明資料集和測試數量。

示意資料要在影片中標明。

---

## 13. 待確認問題

Claude Code 遇到相關功能時先詢問，得到答案前使用預設值。

| 編號 | 問題 | 預設值 | 影響 |
|---|---|---|---|
| Q1 | 正式名稱是什麼 | 浪跡 | 介面、簡報 |
| Q2 | 登入方式 | Google 登入 | M2 |
| Q3 | AWS 帳號是否符合新用戶免費額度 | 先當作沒有額度，用完就關機 | M2、試用 |
| Q4 | 可以從相簿上傳舊照片嗎 | **已定案**：玩家與機構均可從相簿選取；無 EXIF GPS 時強制手動選地點 | M2 |
| Q6 | 「AI 認為很像」提示的錯誤率目標 | 5% | M1 |
| Q7 | 是否保留「受保護」開關 | 保留 | M3 |
| Q8 | 距離上次多遠要提醒機構 | 先不提醒，只顯示距離 | M5 |
| Q9 | 動物醫院清單的資料來源 | 先找政府公開的動物醫院資料，找不到再問使用者；全部標示未合作 | M6 |
| Q10 | 隊友能找到幾位試用者 | 3 位，投票測試至少需要 4 個帳號 | M4、M6 |
| Q11 | 每人每天的上傳上限 | 30 次 | M2 |
| Q12 | 網域名稱 | MVP 先用 vercel.app 免費網址 | M0 |
| Q13 | 誘捕狗是否需要額外提醒 | 建立任務時顯示咬傷風險提醒，需再次勾選 | M6 |
| Q14 | 任務保留天數、每人同時任務上限、月驗證抽查門檻 | 7 天、3 個、10 次 | M6 |
| Q15 | 再次目擊驗證的期限 | 放回後 60 天 | M6 |

---

## 14. 已知限制

0. 誘捕與絕育牽涉動物安全與法規，系統只負責排程、記錄與確認。實際能否誘捕、補助怎麼申請，依各縣市主管機關與合作團體規定。

1. 外觀相近的動物容易認錯，尤其是單色的黑狗、黃狗和同花色的貓。
2. 公開測試資料中的狗來自印尼，不能直接代表台灣的表現。
3. 目擊位置受到拍照的人在哪裡影響，不等於動物真正的活動範圍。
4. 照片無法確認絕育，只有機構或獸醫能確認。
5. 玩家收藏後看得到精確位置，有騷擾或傷害動物的風險。受保護開關只能降低風險。
6. 拍照畫面提醒使用者保持距離，不追逐、不觸摸。受傷或有攻擊性的動物請聯絡當地動保單位。
7. 照片可能拍到路人或車牌。第一版提供檢舉與移除，公開上線前要補上自動模糊與隱私政策。

---

## 15. 參考來源

- 比賽頁面：https://bhuntr.com/tw/competitions/AIforPets
- BIFOR 程式：https://github.com/eugeniodias5/BIFOR
- Sibetan 資料集：https://www.lirmm.fr/YT-BB-Dog_Sibetan/
- 主要特徵模型：https://huggingface.co/open-noodle/pet-recognition-large
- MPDD：https://data.mendeley.com/datasets/v5j6m8dzhv/1
- Cat Individual Images：https://www.kaggle.com/datasets/timost1234/cat-individuals
- HelloStreetCat Individuals：https://www.kaggle.com/datasets/tobiastrein/heellostreetcat-individuals
- 剪耳與 TNVR 說明：https://www.e-info.org.tw/node/236944

---

## 16. UI 設計規範【已定案，嚴格執行】

### 16.1 設計方向：野外觀察手冊

整個產品的感覺是**一本會長大的野外觀察筆記**：米白紙張、墨色文字、像蓋章一樣的收藏標記、手寫感的編號與座標。玩家是觀察員，每隻動物是一頁觀察紀錄。

目標是讓評審一眼看出這是有人設計過的產品，不像 AI 套版生成的網頁。

### 16.2 禁止事項

以下任何一項出現在畫面上，都算未通過驗收。

1. 紫色、藍紫色漸層，或任何大面積漸層背景
2. 毛玻璃效果（backdrop-blur 當裝飾）
3. Emoji 當圖示或裝飾，包括 🐶🐱✨🎉
4. 用 Sparkle、魔杖、機器人圖示代表 AI
5. 「AI 驅動」「智慧」「革命性」這類行銷用語
6. 首頁置中大標題加漸層按鈕的 landing page 版型
7. 所有元件都一樣的大圓角卡片加陰影
8. 預設 Tailwind 藍 `#3B82F6` 當主色
9. 混用多套圖示庫，或同一頁混用線條和實心風格
10. 灰底上放灰字等對比不足的文字
11. 載入時只有轉圈圈，沒有骨架畫面
12. 英文介面文字殘留，例如 Submit、Loading、Cancel

### 16.3 色彩

所有顏色寫成 CSS 變數，放在 `web/styles/tokens.css`，元件只能用變數，不能寫死色碼。

| 變數 | 色碼 | 用途 |
|---|---|---|
| `--paper` | `#F4EFE6` | 頁面底色 |
| `--paper-raised` | `#FBF8F2` | 卡片、表單底色 |
| `--ink` | `#1F2A24` | 主要文字 |
| `--ink-soft` | `#5B655E` | 次要文字 |
| `--line` | `#D9D1C3` | 分隔線、外框 |
| `--moss` | `#2F5D50` | 主色：按鈕、已收藏、連結 |
| `--moss-deep` | `#1E3F36` | 主色按下狀態 |
| `--persimmon` | `#D9693A` | 強調：拍照按鈕、新發現 |
| `--stamp` | `#B23A2E` | 錯誤、移出、檢舉 |
| `--ochre` | `#C9962E` | 待確認、提醒 |
| `--silhouette` | `#2B2B2B` | 未收藏剪影 |

- 主色和強調色每個畫面加起來不超過畫面的 15%。
- 文字與背景對比至少 4.5:1，大字至少 3:1。實作後用工具檢查並記錄結果。
- 第一版只做淺色模式。

### 16.4 字體

| 用途 | 字體 | 授權 |
|---|---|---|
| 標題、動物名字 | jf open 粉圓（jf-openhuninn） | SIL OFL |
| 內文、表單 | Noto Sans TC | SIL OFL |
| 編號、座標、日期、數字 | IBM Plex Mono | SIL OFL |

- 字體自行託管，不從外部 CDN 即時載入，中文字體做子集化。
- 字級只用這些：12、14、16、20、24、32 px。內文 16 px，行高 1.6。
- 動物編號固定格式 `No.0042`，日期 `2026.12.22`，座標小數 4 位，都用等寬字體。

### 16.5 圖示

**只使用 Phosphor Icons**（MIT 授權，套件 `@phosphor-icons/react`）。

- 預設 `weight="regular"`，尺寸 20 或 24 px。
- 選中、已收藏的狀態才用 `weight="fill"`。
- 圖示顏色跟隨文字顏色，不單獨上彩色。
- 只有圖示沒有文字的按鈕，必須加 `aria-label`，點擊範圍至少 44 x 44 px。

**圖示對照表**：同一個意思全站只能用同一個圖示。

| 意思 | Phosphor 圖示 |
|---|---|
| 狗 | `Dog` |
| 貓 | `Cat` |
| 拍照 | `Camera` |
| 地圖 | `MapTrifold` |
| 圖鑑 | `BookOpenText` |
| 我的 | `UserCircle` |
| 投票 | `UsersThree` |
| 同意、不同意 | `ThumbsUp`、`ThumbsDown` |
| 目擊位置 | `MapPin` |
| 軌跡 | `Path` |
| 目前定位 | `Crosshair` |
| 時間軸、歷史 | `ClockCounterClockwise` |
| 未收藏 | `LockSimple` |
| 剛解鎖 | `LockSimpleOpen` |
| 剪耳 | `Scissors` |
| 絕育已確認 | `SealCheck` |
| 受保護 | `ShieldCheck` |
| 受傷、提醒 | `WarningCircle` |
| 待確認 | `HourglassMedium` |
| 移出照片 | `ImageBroken` |
| 檢舉 | `Flag` |
| 機構 | `Buildings` |
| 匯出 | `DownloadSimple` |
| 篩選 | `FunnelSimple` |
| 新發現 | `PawPrint` |
| 返回 | `CaretLeft` |
| 關閉 | `X` |
| 行動 | `HandHeart` |
| 誘捕籠 | `Package` |
| 借籠點 | `Warehouse` |
| 獸醫院 | `Stethoscope` |
| 掃描 QR Code | `QrCode` |
| 看守計時 | `Timer` |
| 放回原地 | `ArrowCounterClockwise` |
| 排行榜 | `Trophy` |
| 收據證明 | `Receipt` |
| 徽章 | `Medal` |
| 晶片 | `Cpu` |
| 監督後台 | `ChartBar` |
| AI 辨識設定 | `SlidersHorizontal` |
| 儲存成功確認 | `Check` |
| 全螢幕 / 展開 | `ArrowsOut` |

使用前用 Context7 確認圖示名稱存在於目前版本的 `@phosphor-icons/react`，不存在時先問使用者。

需要新的圖示時，先加進這張表，再使用。

### 16.6 版面與元件

- 手機優先，設計寬度 390 px，最大內容寬度 480 px，在電腦上置中顯示。
- 間距只用 4 的倍數：4、8、12、16、24、32、48。
- 圓角：按鈕 10 px、卡片 14 px、標籤全圓角。不要全部都一樣大。
- 卡片用 1 px `--line` 外框區分，不用陰影。只有浮在地圖上的元件可以有一層淡陰影。
- 紙張底色可以加非常淡的紙紋，透明度不超過 4%，不能影響文字辨識。
- 底部導覽列固定 5 格：地圖、圖鑑、拍照、行動、我的。「行動」頁集中投票、誘捕任務與排行榜。拍照在正中間，用 `--persimmon` 圓形大按鈕，比其他按鈕高出一截。
- 機構後台在電腦上使用，寬度最大 1200 px，左側導覽列，資料用表格呈現，風格維持同一套色彩與字體但更緊湊。

### 16.7 關鍵畫面

**圖鑑**

- 每列 3 格，每格是一頁「觀察卡」：上方是照片或剪影，下方是編號與名字。
- 未收藏：`--silhouette` 剪影加 `LockSimple`，名字寫「？？？」，編號仍顯示。
- 已收藏：照片，右上角一個 `--moss` 的圓形印章，裡面是 `Dog` 或 `Cat` 的實心圖示。
- 上方有收藏進度「已觀察 12 / 38」，用等寬字體。

**誘捕任務頁**

- 上方是一條直向進度軸，每個狀態一個節點：已完成實心 `--moss`，目前節點 `--persimmon`，未來節點只有外框。
- 每個節點下面是時間、負責的人或單位、照片縮圖。
- 看守中顯示大型倒數計時，等寬字體，接近時間變 `--ochre`，逾時變 `--stamp`。
- 底部固定一個主要按鈕，只放目前這一步該做的事，例如「我已放置籠子」。

**夥伴介面**（獸醫院、借籠點）

- 首頁就是待辦清單，一列一筆，大字。
- 掃 QR Code 按鈕固定在底部，佔滿寬度。
- 獸醫院表單一頁完成：晶片結果、手術結果、術後照片、備註。必填未完成時按鈕不能按。

**排行榜**

- 上方切換「絕育榜」「發現榜」，再切換本月與全部。
- 像一張公告欄：前 3 名用印章樣式標名次，不用金銀銅獎盃配色。
- 每列：名次、暱稱、數量、徽章。
- 自己的那列固定顯示在底部。

**解鎖時刻**（Demo 的核心畫面，要做得最用心）

1. 剪影停 300 ms。
2. 剪影淡出，照片從中央展開，400 ms。
3. 印章從上方落下蓋在右上角，帶一點回彈，250 ms，同時手機輕震動（支援的裝置）。
4. 顯示名字、編號、第一次被觀察的日期。
- 總長不超過 1.2 秒，可以點一下跳過。
- 使用者開啟「減少動態效果」時，直接顯示結果。

**比對頁**

- 拍到的照片放上方，下方是候選橫向列表。
- 相似度用三格刻度表示：很像三格、有點像兩格、不太像一格，搭配文字。不能顯示百分比。
- 「都不是，這是新的」是完整寬度的次要按鈕，跟候選一樣顯眼，不能藏起來。

**個體頁**

- 版面像一頁觀察紀錄：大照片、名字、編號、物種圖示、絕育與剪耳標籤。
- 時間軸用左側一條細線串起每次目擊，每筆有日期、縮圖、地點。
- 目擊地圖用和底色相近的淡色底圖，軌跡用 `--moss` 虛線。

**地圖**

- 底圖選淡色、低飽和度的樣式，配合紙張色調。
- 已收藏的動物顯示圓形頭像，外框 `--moss`。
- 未收藏的顯示剪影圖示，放在模糊網格中心，網格用很淡的虛線框起來。

### 16.8 動態效果

- 一般轉場 150 到 250 ms，緩動用 `cubic-bezier(0.2, 0.8, 0.2, 1)`。
- 只對 transform 和 opacity 做動畫。
- 除了解鎖時刻，不做彈跳、旋轉、閃爍。
- 全站遵守 `prefers-reduced-motion`。

### 16.9 狀態畫面

每個列表與頁面都要設計這四種狀態，不能留白：

| 狀態 | 做法 |
|---|---|
| 載入中 | 和內容同形狀的骨架，紙色上的淡色塊 |
| 沒有資料 | 一個大的線條圖示加一句話，例如圖鑑空白時：「還沒有觀察紀錄，出門拍第一隻吧」，下方放拍照按鈕 |
| 發生錯誤 | `WarningCircle` 加原因加「再試一次」按鈕 |
| AI 服務暫停 | `HourglassMedium`，說明照片已保存，恢復後會自動比對 |

### 16.10 文字語氣

- 用觀察員的口吻，簡短、具體、溫和。
- 按鈕用動詞：「拍下來」「是這隻」「都不是，這是新的」「移出這張照片」。
- 用「觀察」「目擊」「紀錄」，不用「捕捉」「抓到」，避免讓人覺得可以去追動物。
- 錯誤訊息說明發生什麼和下一步，不說「發生未知錯誤」。
- 所有介面文字集中在 `web/lib/copy.ts`，方便統一修改。

### 16.11 實作方式

- **不使用 Tailwind**【已定案，依實作調整】。樣式寫在 inline style 或 CSS Modules，顏色、字級、間距、圓角一律用 `var(--*)` 變數，禁止寫死色碼與數值。共用樣式抽成元件，不要每頁複製貼上。
- 先做 `/design` 頁面，展示所有色彩、字體、圖示、按鈕、標籤、卡片、四種狀態畫面，經使用者確認後才開始做 M2 的畫面。
- 剪影圖**可以使用網路上的剪影素材**，貓狗各準備坐姿、站姿、躺姿等多種，讓圖鑑不會每格都長一樣。規則：
  - 只用授權允許商業使用與修改的素材，優先 CC0 或公有領域，例如 Openclipart；SVG Repo 等網站要逐張看授權。需要署名的，在 `/about` 列出。
  - 每張素材記錄在 `web/public/silhouettes/LICENSES.md`：檔名、來源網址、作者、授權。沒有記錄的不准使用。
  - 不使用卡通角色、品牌吉祥物或有名的插畫作品。
  - 優先選 SVG。下載後統一處理：填色改成 `--silhouette`、去掉多餘元素、視覺大小與留白一致、檔案壓縮。
  - 剪影依物種隨機分配但固定，同一隻動物每次顯示同一張。
  - 剪影素材是通用圖，不可以用該動物的真實照片去背產生，避免洩漏未收藏動物的外觀。

### 16.12 UI 驗收

每個里程碑結束時，逐項檢查並回報：

1. 第 16.2 節的禁止事項全部沒有出現
2. 元件中沒有寫死的色碼與數值，全部使用 var(--*)
3. 只用了 Phosphor，且都在對照表內
4. 每個頁面都有四種狀態
5. 在 390 px 寬的手機畫面截圖，沒有文字被截斷或重疊
6. 對比度檢查通過
7. 開啟減少動態效果時，解鎖時刻直接顯示結果

---

## 17. 競賽規範對應【已定案】

依「法國皇家 AI for Pets 創新徵件計畫 注意事項」，系統與提案必須符合以下規定。

| 注意事項 | 對系統的要求 |
|---|---|
| 第 12、13、16 點：揭露 AI 與外部資源 | `/about` 與提案附錄列出所有模型、API、開源套件、資料集、字體、剪影素材，各附授權與來源。新增外部資源時同步更新 `docs/THIRD_PARTY.md` |
| 第 13 點：新增開發建議占 60% 以上 | 在 `docs/THIRD_PARTY.md` 區分「使用既有」與「團隊自行開發」的部分 |
| 第 31、32 點：貓犬影像、定位、收容資料需合法授權 | 回測資料集**只使用授權明確允許的**。授權不明或不允許的資料集不可使用，先問使用者。外部單位提供的資料需有書面同意，存放在私有位置，用完依約刪除 |
| 第 33、35 點：不得宣稱診斷或取代獸醫 | 「受傷」「疑似懷孕」只是觀察紀錄，不做判斷。誘捕流程中凡提供術後照顧或健康相關建議的畫面，都要清楚顯示注意事項第 35 點的提示文字，不可只放在頁尾或條款 |
| 第 34 點：產品宣稱 | 系統與提案不提及或推薦任何寵物食品品牌產品 |
| 第 36 點：動物福利，不得過度監控或讓動物處於危險 | 只用拍照觀察，不使用穿戴裝置或定位器。拍照頁提醒保持距離、不追逐、不餵食引誘拍照。誘捕流程保留安全須知、看守提醒、晶片掃描、獸醫判斷、放回原地。不為了測試功能而實際誘捕動物，Demo 的誘捕流程使用示意資料 |

**提示文字**（第 35 點原文，用於誘捕照顧建議畫面）：

> 本作品提供之資訊僅供輔助參考，不能取代獸醫師之診斷、治療或專業建議。貓犬之健康與營養需求可能因個體狀況而異，如有健康疑慮或需要調整飲食與照護方式，請諮詢合格獸醫師。

---

## 18. 誘捕任務模組【已定案，取代第 5.8、5.9 節】

本節取代第 5.8、5.9 節，以及第 4、10、11 節中與誘捕、排行榜有關的頁面、資料表與 API。有衝突時以本節為準。

### 18.1 概念

誘捕絕育是系統裡的**任務**。使用者從任務板接任務，系統一步步帶他完成準備、借籠或購籠、誘捕、送醫、術後、放回、還籠，最後經驗證計入**絕育榜**。

**原則**

1. **先準備好再誘捕**：沒有預約醫院、沒有籠子、沒有術後安置空間，不能進入放籠步驟。
2. **全程有人看守**：籠子放下後不能離開視線。
3. **一隻動物同時只能有一個進行中的任務**，避免重複誘捕。
4. **只算經過驗證的結果**，不算嘗試次數。
5. 系統只提供引導與紀錄。補助規定、借籠規定以各單位公告為準，畫面要顯示資料來源與最後確認日期。

### 18.2 任務板 `/trap`

分成五個分頁：

| 分頁 | 內容 |
|---|---|
| 推薦任務 | 附近 `possibly_intact` 或 `unknown` 的動物。只提供篩選，不排分數：母的、近期疑似懷孕或帶幼崽、新出現、受傷、距離 |
| 我的任務 | 進行中與已完成的任務 |
| 借誘捕籠 | 附近借籠點地圖與清單、我的借用紀錄、社群借籠 |
| 購買指南 | 誘捕籠種類、尺寸、價格區間、購買管道 |
| 補助方案 | 各縣市與民間絕育補助，見 18.6 |

**接任務**

- 從推薦任務、動物個體頁，或「這附近有一群還沒紮的」建立區域任務。
- 接下後保留 7 天【待確認】。7 天內沒有進入「準備完成」，任務自動釋出，動物回到推薦清單。
- 每人同時最多 3 個進行中任務【待確認】。
- 可以邀請最多 2 位協助者。協助者不會計入絕育榜，但會計入個人頁的「協助次數」。
- 受保護動物、已有進行中任務的動物不能被接。

### 18.3 任務流程與狀態

```
claimed 接任務
  → preparing 準備中（完成檢查清單）
  → ready 準備完成
  → set 已放籠（開始看守計時）
  → trapped 已誘捕
  → at_vet 已送醫
  → 結果：neutered 已絕育 / already_neutered 已絕育過 / chip_found 有晶片 / vet_declined 醫生判斷不宜
  → recovering 術後休養
  → released 已放回
  → completed 完成（借的籠子已歸還）
其他：cancelled 取消、expired 逾期釋出、retry 這次沒抓到（回到 ready，可再放籠）
```

`already_neutered`、`vet_declined` 可以直接到 `released`。`chip_found` 改走走失寵物流程，不需要放回。

#### 準備檢查清單（`preparing` → `ready`）

必填項目完成才能進入 `ready`：

| 項目 | 必填 | 說明 |
|---|---|---|
| 已讀安全須知 | 是 | 只需第一次 |
| 確認可能無主 | 是 | 勾選：沒有項圈、問過附近居民或餵養人。有疑慮改走走失協尋 |
| 選擇費用來源 | 是 | 補助方案或自費。用補助時填名額到期日，見 18.6 |
| 已預約醫院 | 是 | 選醫院、填預約日期時間 |
| 已取得誘捕籠 | 是 | 來源：借用、自有、購買，見 18.4、18.5 |
| 術後安置空間 | 是 | 勾選：安靜、有遮蔽、不會被他人打開 |
| 通知附近餵養人 | 否 | 建議誘捕前一天大家暫停餵食，水不停 |
| 備好遮蓋用的布 | 否 | 抓到後立刻蓋上可以減少衝撞受傷 |

檢查清單頁面要顯示第 17 節的提示文字，因為內容涉及禁食與照護。

#### 放籠與看守（`set`）

- 放籠時記錄 GPS 與照片。
- 畫面顯示看守計時：**每 30 分鐘提醒回報一次**【已定案】。
- 超過 2 小時沒有回報，任務標示「可能無人看守」，通知協助者與所屬機構。
- 提示：避開烈日與雨、不要放在他人私有土地、跟附近居民說明以免籠子被打開或拿走。
- 「這次沒抓到」：回報收籠，狀態回到 `ready`，可以改天再試。

#### 誘捕成功（`trapped`）

1. 拍籠內照片，系統比對是不是目標動物。
2. **抓到已剪耳的**：提示通常已絕育，可以原地放走，並記錄成一筆目擊。
3. **抓到別隻**：可以改成對這隻進行，系統建立或連結動物檔案；或原地放走。
4. 提示：立刻蓋布、移到安全地方、不要放在公共空間。

#### 送醫與結果（`at_vet` → 結果）

- 必須勾選「已請醫院掃描晶片」並選擇結果才能往下。
- 有晶片：停止手術，系統顯示聯絡動保處的方式，任務結束為 `chip_found`。
- 絕育證明照 18.7 上傳。
- 有些補助方案要求術前公告尋主，系統依方案顯示對應步驟，見 18.6。

#### 術後休養（`recovering`）

- 由醫院或使用者填寫「醫生建議最早放回時間」，系統到時提醒。
- 沒有填時顯示一般參考：公貓約 1 到 2 天、母貓約 3 到 7 天，實際依獸醫判斷。
- 此頁必須顯示第 17 節提示文字。

#### 放回（`released`）

- 放回位置需在誘捕地點 200 公尺內，超過要填原因並通知機構。
- 建議傍晚放回、打開籠門讓牠自己走。
- 拍放回照片並記錄 GPS。

#### 完成（`completed`）

- 籠子是借的：使用者回報已歸還才算完成。歸還不影響絕育榜計分，但逾期未還會暫停接新任務。
- 籠子是自有或購買的：放回即完成。

### 18.4 借誘捕籠

#### 借籠點資料 `cage_lenders`

由管理員建立與維護，來源可以是縣市動保單位、協會、社區或合作商店。每筆包含：

- 名稱、類型、縣市、地址、電話、服務時間
- 借用資格：例如是否限設籍該縣市
- 應備文件：例如身分證正本、申請書
- 費用：免費或押金金額
- 借用期限、可展延次數與每次天數
- 遺失或損壞賠償規定
- 其他規定：例如需里長或議員協助申請、借到後幾天內要取籠
- 籠子種類：貓籠、犬籠、雙門
- 資料來源網址、最後確認日期

畫面一律加上「借用前請先致電確認」。超過 90 天沒有重新確認的資料，顯示「資料可能過期」。

**初始資料**：先建立已查到公開規定的縣市，例如桃園、臺中、新竹市、基隆、高雄，各附官方來源。其他縣市待補，畫面顯示「尚未收錄，請洽當地動保單位或撥 1959」。

#### 我的借用紀錄 `cage_loans`

使用者向外部單位借籠後，在系統記錄：

- 借用單位、借用日期
- 系統依該單位規則算出歸還日，到期前 2 天提醒
- 展延紀錄，不能超過該單位的展延上限
- 歸還日期，可附歸還照片

#### 社群借籠

- 使用者可以在「我的誘捕籠」登記自己的籠子，並選擇「可借給附近的人」。
- 其他人提出借用申請，只顯示出借者暱稱與大約區域。出借者同意後，雙方才看得到彼此的聯絡方式。
- 借用期間與歸還照借用紀錄處理。
- 系統不處理押金或金流，雙方自行約定。
- 可以檢舉不還籠的使用者，屬實會暫停誘捕資格。

### 18.5 購買指南 `/trap/buy`

靜態內容頁，由管理員維護：

- **種類**：踏板式單門、踏板式雙門、折疊式。雙門較方便術後照顧與換籠。
- **尺寸**：小型適合幼貓，大型適合成貓，特大型可容納較大的貓或小型犬。頁面列出常見尺寸範例與適用體型。
- **價格區間**：列出目前市面常見價格範圍，附查詢日期。
- **購買管道**：寵物用品店、網購平台、部分協會義賣。**不放聯盟行銷連結，不推薦特定賣家**；如放外部連結，標明「非業配」。
- **其他用品**：遮蓋用的布、手套、誘食用的食物、報紙或尿布墊。
- 底部提醒：先問附近能不能借，只是偶爾用一次，借比買划算。

### 18.6 補助方案 `subsidy_programs`

由管理員維護，每筆包含：名稱、主辦單位、適用縣市、適用對象（物種與性別）、補助內容、申請方式、名額期限、是否需先申請再誘捕、是否限合作醫院、是否需術前公告、是否需放回原地、來源網址、最後確認日期。

**系統行為**

- 使用者在檢查清單選方案時，系統依目標動物的物種、性別與所在縣市，標示「可能符合」或「不符合」，並說明原因。性別未知時顯示「需確認性別」。
- 方案要求「先申請再誘捕」時，檢查清單會要求先填名額取得日與到期日，到期前 5 天提醒。
- 方案要求術前公告時，`trapped` 之後插入「公告尋主」步驟，記錄公告位置與天數。
- 系統**不代替使用者申請**，只顯示申請方式與聯絡資訊。
- 不使用任何單位的 logo，不寫合作，除非已有書面同意。

**初始資料**：台灣之心紮浪浪計畫、臺北市支持流浪貓絕育計劃協會助紮、新北市愛心民眾流浪犬貓絕育補助。內容依各單位官網，附來源與確認日期。

### 18.7 驗證

沿用原規則：

- 上傳醫院收據或病歷照片、術後剪耳照片、選擇醫院。
- 收據照片做重複比對，同一張不能用兩次。
- 符合任一條件變成「已驗證」：合作醫院確認、機構審核、放回後 60 天內有其他使用者拍到同一隻且剪耳位置一致。
- 驗證後自動更新動物檔案的絕育、剪耳、性別、晶片。術後照片新增 `kind = clinical` 目擊，不算入目擊範圍。
- 驗證前顯示「已回報絕育，待驗證」，不計入區域絕育率與絕育榜。

### 18.8 絕育榜與發現榜

| 榜單 | 計算 |
|---|---|
| **絕育榜** | 誘捕者本人完成、且已驗證的任務數。結果為 `neutered`、`already_neutered`、`chip_found` 都算一次 |
| **發現榜** | 由自己建立、且已變成 `active` 的動物數 |

- 一隻動物一輩子只會被計入一次絕育。
- 協助者不計入絕育榜，個人頁顯示協助次數。
- 分本月與全部時間，可依縣市篩選；同分時先達成者排前面。
- 單月超過 10 次驗證的使用者，標示給管理員抽查【待確認】。
- 造假查證屬實，取消排名資格並收回分數。
- 榜單只顯示暱稱、數量、徽章，不顯示位置。使用者可以選擇不上榜。

### 18.9 提醒

| 時機 | 提醒 |
|---|---|
| 接任務第 5 天仍未準備完成 | 任務即將釋出 |
| 補助名額到期前 5 天 | 名額即將到期 |
| 預約前一天 | 確認籠子與誘捕時間，提醒前一天暫停餵食但給水 |
| 放籠後每 30 分鐘 | 回報看守 |
| 放籠後 2 小時未回報 | 通知協助者與機構 |
| 建議放回時間到 | 可以準備放回 |
| 借籠歸還日前 2 天 | 準備還籠 |
| 借籠逾期 | 暫停接新任務 |

提醒用 App 內通知與 Email，不使用付費推播。

### 18.10 頁面

| 路徑 | 內容 |
|---|---|
| `/trap` | 任務板五個分頁 |
| `/trap/learn` | 安全須知 |
| `/trap/tasks/[id]` | 任務進度：直向狀態軸、目前步驟的檢查清單或表單、看守計時 |
| `/trap/lenders/[id]` | 借籠點詳細規定與導航按鈕 |
| `/trap/cages` | 我的誘捕籠、我的借用紀錄、社群借籠申請 |
| `/trap/buy` | 購買指南 |
| `/trap/programs/[id]` | 補助方案詳細說明 |
| `/trap/clinics` | 動物醫院地圖，標示合作與紮浪浪合作 |
| `/org/trap` | 進行中任務、可能無人看守、待驗證證明、逾期借籠 |
| `/admin/lenders`、`/admin/programs` | 維護借籠點與補助方案 |

### 18.11 資料表

```sql
create table cage_lenders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('government','association','community','store')),
  city text not null,
  address text, lat double precision, lng double precision,
  phone text, opening_hours text,
  eligibility text, documents text,
  fee text, loan_days int, max_extensions int, extension_days int,
  compensation text, other_rules text,
  cage_types text[] not null default '{}',
  source_url text not null,
  verified_at date not null,
  active boolean not null default true
);

create table user_cages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  size text not null check (size in ('kitten','cat','large')),
  doors int not null default 1,
  lendable boolean not null default false,
  area_lat double precision, area_lng double precision,
  status text not null default 'available'
    check (status in ('available','lent','in_use','retired'))
);

create table cage_loans (
  id uuid primary key default gen_random_uuid(),
  borrower_id uuid not null references profiles(id) on delete cascade,
  lender_id uuid references cage_lenders(id),
  user_cage_id uuid references user_cages(id),
  task_id uuid references trap_tasks(id),
  status text not null default 'requested'
    check (status in ('requested','approved','borrowed','returned','overdue','rejected')),
  borrowed_at date, due_at date, extensions int not null default 0,
  returned_at date, return_photo_path text,
  created_at timestamptz not null default now()
);

create table subsidy_programs (
  id uuid primary key default gen_random_uuid(),
  name text not null, organizer text not null,
  cities text[] not null default '{}',
  species text[] not null default '{}',
  excluded text[] not null default '{}',
  coverage text not null, how_to_apply text not null,
  quota_days int,
  apply_before_trap boolean not null default false,
  partner_clinics_only boolean not null default false,
  requires_notice_days int,
  requires_return boolean not null default true,
  source_url text not null, verified_at date not null,
  active boolean not null default true
);

create table trap_task_helpers (
  task_id uuid references trap_tasks(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (task_id, user_id)
);

create table trap_checklist (
  task_id uuid references trap_tasks(id) on delete cascade,
  item text not null,
  done_at timestamptz,
  value jsonb,
  primary key (task_id, item)
);
```

`trap_tasks` 新增欄位：`claimed_at`、`release_by`（保留期限）、`program_id`、`quota_obtained_at`、`quota_expires_at`、`appointment_at`、`cage_source`（`borrowed`、`own`、`bought`）、`loan_id`、`earliest_release_at`、`notice_started_at`。狀態值改用 18.3 的清單。

### 18.12 圖示

加入第 16.5 節對照表：

| 意思 | Phosphor 圖示 |
|---|---|
| 任務 | `Target` |
| 檢查清單 | `ListChecks` |
| 購買指南 | `ShoppingBag` |
| 補助方案 | `HandCoins` |
| 社群借籠 | `Handshake` |
| 協助者 | `UserPlus` |

使用前先用 Context7 確認圖示名稱存在。

### 18.13 驗收

1. 一隻示意母貓：接任務、完成檢查清單、登記向桃園借籠、放籠、30 分鐘回報、誘捕、掃晶片、上傳收據與術後照片、術後休養提醒、放回、還籠，全部走完。
2. 機構驗證後，動物檔案變成已絕育，絕育榜加一。
3. 選擇只補助公貓與母犬貓的方案時，目標是公犬會顯示不符合。
4. 放籠後 2 小時不回報，機構後台出現警示。
5. 借籠逾期後不能接新任務。
6. 同一隻動物無法被兩個人同時接任務。
