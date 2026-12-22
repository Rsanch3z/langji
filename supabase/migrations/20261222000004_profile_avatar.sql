-- 新增頭像欄位到 profiles
alter table profiles
  add column if not exists avatar_path text;

-- avatars bucket（若不存在）
-- 注意：bucket 要在 Supabase Dashboard → Storage 建立，或已存在時忽略
-- insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
-- on conflict (id) do nothing;

-- 允許使用者讀自己的頭像
create policy "user reads own avatar"
  on storage.objects for select
  using (
    bucket_id = 'photos'
    and name like 'avatars/' || auth.uid()::text || '%'
  );

-- 允許使用者上傳自己的頭像
create policy "user uploads own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'photos'
    and name like 'avatars/' || auth.uid()::text || '%'
  );

-- 允許使用者覆蓋自己的頭像
create policy "user updates own avatar"
  on storage.objects for update
  using (
    bucket_id = 'photos'
    and name like 'avatars/' || auth.uid()::text || '%'
  );
