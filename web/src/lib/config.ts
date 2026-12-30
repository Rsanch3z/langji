/* 可調整的設定值 — 所有【待確認】項目集中於此，不要寫死在各處 */

export const config = {
  /* Q1: 正式名稱 */
  appName: "浪跡",

  /* Q2: 登入方式 */
  authProvider: "google" as const,

  /* Q3: AWS 帳號額度假設 */
  awsAssumeFreeTier: false,

  /* Q4: 相簿上傳 */
  playerCanUploadFromLibrary: false,
  orgCanUploadFromLibrary: true,

  /* Q5: 投票通過標準 */
  voteMinCount: 3,
  votePassRatio: 2 / 3,

  /* Q6: 自動解鎖可接受的錯誤率 */
  autoUnlockMaxErrorRate: 0.05,

  /* Q7: 受保護開關 */
  protectedFeatureEnabled: true,

  /* Q8: 距離提醒門檻 — 目前先只顯示距離，不主動提醒 */
  distanceAlertKm: null as number | null,

  /* Q9: 動物醫院清單資料來源 — 先找政府公開資料，全部標示未合作 */
  clinicDataSource: "government_open_data",

  /* Q10: 試用人數（投票測試需要至少 4 個帳號） */
  trialUserCount: 3,

  /* Q11: 每人每天的上傳上限 */
  dailyUploadLimit: 30,

  /* Q12: 網域名稱 — 待使用者購買後填入 */
  domain: "",

  /* Q13: 誘捕狗是否需要額外提醒 — 建立任務時顯示咬傷風險提醒，需再次勾選 */
  dogTrapExtraWarning: true,

  /* Q14: 看守提醒間隔、無人看守門檻、放回距離 */
  trapCheckInIntervalMin: 60,
  trapUnattendedThresholdHours: 6,
  trapMaxReleaseDistanceM: 200,

  /* Q15: 再次目擊驗證的期限（放回後幾天內） */
  resightingVerificationDays: 60,

  /* 位置模糊網格（經緯度各 0.005 度） */
  locationGridDeg: 0.005,

  /* 比對頁最多顯示幾隻候選 */
  matchCandidateCount: 5,

  /* 投票有效期（天） */
  voteExpiryDays: 7,

  /* T_high — 由回測決定，尚未跑回測時設為 null，所有紀錄進 pending */
  tHighDog: null as number | null,
  tHighCat: null as number | null,

  /* 步驟 5 表單降分（暫定值，待回測校正）*/
  match: {
    penaltySex:        0.05,  // 性別衝突
    penaltyColor:      0.05,  // 毛色衝突（差異大）
    penaltyColorNear:  0.02,  // 毛色衝突（相近色）
    penaltyEarNotch:   0.05,  // 剪耳衝突（動物已剪耳，觀察到未剪）
  },

  /* 點數設定（點數只顯示在個人頁，排行榜依數量排名） */
  points: {
    newSighting: 10,
    confirmMatch: 10,
    clearEarPhoto: 5,
    vote: 2,
  },
} as const;
