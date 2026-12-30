-- 帳號條款同意時間（SPEC §9 第 3 點）
alter table profiles
  add column if not exists accepted_terms_at timestamptz;

-- 為 null 的既有帳號視為尚未同意（首次操作時會跳出條款頁）
comment on column profiles.accepted_terms_at
  is '使用者同意使用條款與隱私政策的時間；null = 尚未同意';
