-- 機構 AI 辨識設定（SPEC §12 M7 機構功能）
-- 允許機構自訂相似度門檻，並記錄調整歷程

create table if not exists org_ai_settings (
  org_id              uuid references organizations(id) on delete cascade primary key,
  similarity_threshold float not null default 0.72
    check (similarity_threshold between 0.50 and 0.99),
  autoconfirm_threshold float not null default 0.90
    check (autoconfirm_threshold between 0.70 and 0.99),
  updated_at          timestamptz not null default now()
);

alter table org_ai_settings enable row level security;

-- 機構成員可讀自己的設定
create policy "org read own ai settings"
  on org_ai_settings for select
  to authenticated
  using (
    org_id in (
      select id from organizations
      where id in (
        select org_id from profiles
        where id = auth.uid() and role in ('org', 'admin')
      )
    )
  );

-- 機構成員可寫自己的設定（service role 用於 API）
-- API 層透過 service role 完成，不需 RLS insert/update policy
