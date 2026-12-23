create table org_announcements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references organizations(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('education','emergency','tnr_event','adoption','notice')),
  title text not null,
  body text not null,
  area text,
  starts_at timestamptz,
  ends_at timestamptz,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table org_announcements enable row level security;

-- Orgs can only see their own org's announcements
create policy "org see own announcements" on org_announcements
  for select using (
    exists (
      select 1 from profiles
      where profiles.id = auth.uid()
      and profiles.role in ('org','admin')
    )
  );

-- Only org members can insert/update/delete
create policy "org manage own announcements" on org_announcements
  for all using (
    exists (
      select 1 from profiles
      where profiles.id = auth.uid()
      and profiles.role in ('org','admin')
    )
  );
