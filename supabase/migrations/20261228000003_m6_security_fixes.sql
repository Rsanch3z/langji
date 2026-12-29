-- S1: 移除 profiles UPDATE RLS 政策（所有更新改走 service role API，§11）
-- 防止使用者直接用 anon key 把自己 role 改為 org/admin
drop policy if exists "user updates own profile" on profiles;

-- S5: 移除示範帳號的 email_confirmed_at，防止在正式環境登入
update auth.users
set email_confirmed_at = null
where id = '00000000-0001-4000-8000-000000000001'
  and email = 'demo_trapper@langji.demo';

-- P6: 新增 animals.city 欄位供排行榜縣市篩選（SPEC §5.9）
alter table animals add column if not exists city text;

-- P4: trap_tasks 已有 clinic_id 欄位（schema line 240），確認索引存在
create index if not exists trap_tasks_clinic_id_idx on trap_tasks(clinic_id);
