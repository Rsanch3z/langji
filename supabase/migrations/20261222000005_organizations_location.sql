-- 機構地點欄位（供地圖顯示）
alter table organizations
  add column if not exists org_type text check (org_type in ('gov_dept','ngo','vet_hospital','shelter','station')),
  add column if not exists address text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists phone text,
  add column if not exists website text,
  add column if not exists is_demo boolean not null default false;

-- 開放已登入使用者讀已審核機構（供地圖顯示合作單位）
create policy "authenticated reads approved orgs"
  on organizations for select
  using (
    status = 'approved'
    and auth.uid() is not null
  );

-- 機構申請表（使用者填寫，待管理員審核）
create table if not exists org_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  org_name text not null,
  org_type text not null check (org_type in ('gov_dept','ngo','vet_hospital','shelter','station')),
  contact_name text not null,
  contact_email text not null,
  phone text,
  address text,
  purpose text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table org_applications enable row level security;

create policy "user reads own application"
  on org_applications for select
  using (auth.uid() = user_id);

create policy "user submits application"
  on org_applications for insert
  with check (auth.uid() = user_id);

create policy "admin manages applications"
  on org_applications for all
  using (
    exists (select 1 from profiles where id = auth.uid() and role = 'admin')
  );
