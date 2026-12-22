-- 浪跡 initial schema  v0.9
-- Apply via Supabase Dashboard > SQL Editor

create extension if not exists vector;

-- ───────────────────────────────────────────
-- 組織
-- ───────────────────────────────────────────
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

-- ───────────────────────────────────────────
-- 使用者資料
-- ───────────────────────────────────────────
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

-- ───────────────────────────────────────────
-- 動物
-- ───────────────────────────────────────────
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

-- ───────────────────────────────────────────
-- 目擊紀錄
-- ───────────────────────────────────────────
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

-- ───────────────────────────────────────────
-- 特徵向量
-- ───────────────────────────────────────────
create table embeddings (
  sighting_id uuid references sightings(id) on delete cascade,
  model_version text not null,
  embedding vector(512) not null,
  primary key (sighting_id, model_version)
);

-- ───────────────────────────────────────────
-- 比對候選
-- ───────────────────────────────────────────
create table match_candidates (
  sighting_id uuid references sightings(id) on delete cascade,
  animal_id uuid references animals(id) on delete cascade,
  rank int not null,
  similarity real not null,
  nearby boolean not null default false,
  primary key (sighting_id, animal_id)
);

-- ───────────────────────────────────────────
-- 收藏
-- ───────────────────────────────────────────
create table collections (
  user_id uuid references profiles(id) on delete cascade,
  animal_id uuid references animals(id) on delete cascade,
  first_sighting_id uuid references sightings(id),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, animal_id)
);

-- ───────────────────────────────────────────
-- 投票案件 & 票
-- ───────────────────────────────────────────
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
  reason text,
  created_at timestamptz not null default now(),
  primary key (case_id, user_id)
);

-- ───────────────────────────────────────────
-- 點數
-- ───────────────────────────────────────────
create table points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  sighting_id uuid references sightings(id) on delete set null,
  reason text not null,
  points int not null,
  created_at timestamptz not null default now()
);

-- ───────────────────────────────────────────
-- 檢舉
-- ───────────────────────────────────────────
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

-- ───────────────────────────────────────────
-- 夥伴（獸醫院、借籠點）
-- ───────────────────────────────────────────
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

-- ───────────────────────────────────────────
-- 誘捕
-- ───────────────────────────────────────────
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

create table trap_interest (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);

-- ───────────────────────────────────────────
-- 徽章 & 稽核
-- ───────────────────────────────────────────
create table badges (
  user_id uuid references profiles(id) on delete cascade,
  badge text not null,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge)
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

-- ───────────────────────────────────────────
-- RLS：所有資料表啟用，前端只透過 Next.js 後端（service role）存取
-- ───────────────────────────────────────────
alter table organizations     enable row level security;
alter table profiles          enable row level security;
alter table animals           enable row level security;
alter table sightings         enable row level security;
alter table embeddings        enable row level security;
alter table match_candidates  enable row level security;
alter table collections       enable row level security;
alter table vote_cases        enable row level security;
alter table votes             enable row level security;
alter table points_ledger     enable row level security;
alter table reports           enable row level security;
alter table partners          enable row level security;
alter table service_areas     enable row level security;
alter table cages             enable row level security;
alter table clinics           enable row level security;
alter table trapper_status    enable row level security;
alter table trap_tasks        enable row level security;
alter table trap_events       enable row level security;
alter table trap_interest     enable row level security;
alter table badges            enable row level security;
alter table audit_logs        enable row level security;

-- 前端不直接讀寫，全部走 Next.js API（service role key 繞過 RLS）
-- 只開放使用者讀自己的 profile（供 session 初始化用）
create policy "user reads own profile"
  on profiles for select
  using (auth.uid() = id);

create policy "user inserts own profile"
  on profiles for insert
  with check (auth.uid() = id);

create policy "user updates own profile"
  on profiles for update
  using (auth.uid() = id);

-- ───────────────────────────────────────────
-- Storage bucket（在 Supabase Dashboard 手動建）
-- 名稱：photos，Private bucket
-- ───────────────────────────────────────────
-- 注意：bucket 要在 Dashboard > Storage 手動建立為 Private
-- 只由後端（service role）發短效簽名網址，前端不直接存取
