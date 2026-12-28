-- Demo 誘捕絕育完整循環
-- 目標動物：碧湖公園山徑入口虎斑貓（possibly_intact → confirmed_neutered）
-- 示範用途：展示 §5.8 完整流程，§13 Demo 步驟 6–7

-- 1. 示範誘捕員帳號（固定 UUID，供示範用）
insert into auth.users (
  id, instance_id, email, encrypted_password,
  email_confirmed_at, role, aud, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data
) values (
  '00000000-0001-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'demo_trapper@langji.demo',
  '',
  now(),
  'authenticated',
  'authenticated',
  now() - interval '30 days',
  now() - interval '30 days',
  '{"provider":"email","providers":["email"]}',
  '{}'
) on conflict (id) do nothing;

insert into profiles (id, nickname, role, show_on_leaderboard, created_at)
values (
  '00000000-0001-4000-8000-000000000001',
  '示範誘捕員小林',
  'player',
  true,
  now() - interval '30 days'
) on conflict (id) do nothing;

-- 2. 誘捕員已看完安全須知
insert into trapper_status (user_id, safety_ack_at, suspended)
values (
  '00000000-0001-4000-8000-000000000001',
  now() - interval '20 days',
  false
) on conflict (user_id) do nothing;

-- 3. 完整誘捕任務（planned → released，已驗證）
insert into trap_tasks (
  id, animal_id, trapper_id,
  status, verification, verified_by,
  receipt_path, receipt_hash, postop_path,
  set_lat, set_lng, set_at,
  chip_result, vet_outcome, vet_note,
  release_lat, release_lng, released_at,
  is_demo, created_at
) values (
  '20000000-0001-4000-8000-000000000001',
  '00000000-0082-4000-8000-000000000082',
  '00000000-0001-4000-8000-000000000001',
  'released',
  'verified',
  'org',
  'demo/receipt_demo.jpg',
  'demo_receipt_hash_20261228_001',
  'demo/postop_demo.jpg',
  25.0845, 121.5823,
  now() - interval '5 days',
  'none',
  'neutered',
  '未發現晶片，手術順利，動物狀態良好',
  25.0847, 121.5825,
  now() - interval '4 days',
  true,
  now() - interval '6 days'
) on conflict (id) do nothing;

-- 4. 任務事件（完整六步驟）
insert into trap_events (task_id, actor_id, from_status, to_status, lat, lng, note, created_at)
values
  (
    '20000000-0001-4000-8000-000000000001',
    '00000000-0001-4000-8000-000000000001',
    null, 'planned',
    25.0845, 121.5823,
    '山徑入口發現疑似未絕育的虎斑貓，建立誘捕任務',
    now() - interval '6 days'
  ),
  (
    '20000000-0001-4000-8000-000000000001',
    '00000000-0001-4000-8000-000000000001',
    'planned', 'set',
    25.0845, 121.5823,
    '誘捕籠放置完成，開始等待',
    now() - interval '5 days' + interval '2 hours'
  ),
  (
    '20000000-0001-4000-8000-000000000001',
    '00000000-0001-4000-8000-000000000001',
    'set', 'trapped',
    25.0845, 121.5823,
    '誘捕成功！虎斑貓已入籠',
    now() - interval '5 days' + interval '5 hours'
  ),
  (
    '20000000-0001-4000-8000-000000000001',
    '00000000-0001-4000-8000-000000000001',
    'trapped', 'at_vet',
    25.0845, 121.5823,
    '已送至動物醫院，請醫師掃晶片確認',
    now() - interval '5 days' + interval '7 hours'
  ),
  (
    '20000000-0001-4000-8000-000000000001',
    '00000000-0001-4000-8000-000000000001',
    'at_vet', 'neutered',
    25.0845, 121.5823,
    '未發現晶片，絕育手術完成，已上傳收據與術後照片',
    now() - interval '4 days' + interval '2 hours'
  ),
  (
    '20000000-0001-4000-8000-000000000001',
    '00000000-0001-4000-8000-000000000001',
    'neutered', 'released',
    25.0847, 121.5825,
    '已放回原誘捕地點附近（距離 15 公尺內），動物自行離開',
    now() - interval '4 days' + interval '3 hours'
  )
on conflict do nothing;

-- 5. 驗證後更新動物絕育狀態
update animals
set neuter_status = 'confirmed_neutered'
where id = '00000000-0082-4000-8000-000000000082'
  and is_demo = true;
