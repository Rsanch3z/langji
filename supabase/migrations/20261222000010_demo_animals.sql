-- Demo animals for 圖鑑 / map testing
-- is_demo = true，正式上線後可以 DELETE FROM animals WHERE is_demo = true

insert into animals (id, species, name, status, coat_color, coat_pattern, body_size, ear_shape, ear_notch, sex, neuter_status, is_demo)
values
  ('00000000-0001-4000-8000-000000000001', 'cat',  '小花',   'active',      '三花',   '三花',   '小', '立耳', 'right', 'female', 'confirmed_neutered', true),
  ('00000000-0002-4000-8000-000000000002', 'cat',  '黑皮',   'active',      '黑',     '單色',   '中', '立耳', 'left',  'male',   'confirmed_neutered', true),
  ('00000000-0003-4000-8000-000000000003', 'cat',  null,     'active',      '橘',     '單色',   '小', '立耳', 'none',  'unknown','possibly_intact',    true),
  ('00000000-0004-4000-8000-000000000004', 'cat',  null,     'active',      '虎斑',   '虎斑',   '中', '立耳', 'unclear','male',  'unknown',           true),
  ('00000000-0005-4000-8000-000000000005', 'cat',  null,     'provisional', '白',     '單色',   '小', '立耳', 'none',  'unknown','unknown',           true),
  ('00000000-0006-4000-8000-000000000006', 'dog',  '大黃',   'active',      '黃',     '單色',   '大', '垂耳', 'left',  'male',   'confirmed_neutered', true),
  ('00000000-0007-4000-8000-000000000007', 'dog',  null,     'active',      '黑棕',   '雙色',   '中', '立耳', 'none',  'female', 'possibly_intact',    true),
  ('00000000-0008-4000-8000-000000000008', 'dog',  null,     'active',      '白',     '單色',   '小', '立耳', 'right', 'female', 'confirmed_neutered', true),
  ('00000000-0009-4000-8000-000000000009', 'cat',  null,     'active',      '玳瑁',   '玳瑁',   '小', '立耳', 'right', 'female', 'unknown',           true),
  ('00000000-000a-4000-8000-000000000010', 'cat',  null,     'active',      '灰',     '單色',   '中', '立耳', 'unclear','unknown','unknown',          true)
on conflict (id) do nothing;

-- Demo sightings（需要有 user_id，先用 service role 插，user_id 可以是 null）
-- 注意：photo_path 和 crop_path 用佔位路徑，不實際存在
insert into sightings (id, animal_id, user_id, species, status, kind, photo_path, crop_path, lat, lng, accuracy_m, location_source, taken_at, is_demo)
values
  ('10000000-0001-4000-8000-000000000001', '00000000-0001-4000-8000-000000000001', null, 'cat', 'confirmed', 'field', 'demo/cat1_orig.jpg', 'demo/cat1_crop.jpg', 25.0478, 121.5170, 10, 'gps', now() - interval '5 days', true),
  ('10000000-0002-4000-8000-000000000002', '00000000-0002-4000-8000-000000000002', null, 'cat', 'confirmed', 'field', 'demo/cat2_orig.jpg', 'demo/cat2_crop.jpg', 25.0410, 121.5200, 15, 'gps', now() - interval '3 days', true),
  ('10000000-0003-4000-8000-000000000003', '00000000-0003-4000-8000-000000000003', null, 'cat', 'confirmed', 'field', 'demo/cat3_orig.jpg', 'demo/cat3_crop.jpg', 25.0520, 121.5140, 20, 'gps', now() - interval '7 days', true),
  ('10000000-0004-4000-8000-000000000004', '00000000-0004-4000-8000-000000000004', null, 'cat', 'confirmed', 'field', 'demo/cat4_orig.jpg', 'demo/cat4_crop.jpg', 25.0390, 121.5250, 12, 'gps', now() - interval '1 days', true),
  ('10000000-0005-4000-8000-000000000005', '00000000-0005-4000-8000-000000000005', null, 'cat', 'confirmed', 'field', 'demo/cat5_orig.jpg', 'demo/cat5_crop.jpg', 25.0450, 121.5180, 18, 'gps', now() - interval '10 days', true),
  ('10000000-0006-4000-8000-000000000006', '00000000-0006-4000-8000-000000000006', null, 'dog', 'confirmed', 'field', 'demo/dog1_orig.jpg', 'demo/dog1_crop.jpg', 25.0430, 121.5210, 25, 'gps', now() - interval '2 days', true),
  ('10000000-0007-4000-8000-000000000007', '00000000-0007-4000-8000-000000000007', null, 'dog', 'confirmed', 'field', 'demo/dog2_orig.jpg', 'demo/dog2_crop.jpg', 25.0500, 121.5160, 30, 'gps', now() - interval '4 days', true),
  ('10000000-0008-4000-8000-000000000008', '00000000-0008-4000-8000-000000000008', null, 'dog', 'confirmed', 'field', 'demo/dog3_orig.jpg', 'demo/dog3_crop.jpg', 25.0460, 121.5190, 20, 'gps', now() - interval '6 days', true),
  ('10000000-0009-4000-8000-000000000009', '00000000-0009-4000-8000-000000000009', null, 'cat', 'confirmed', 'field', 'demo/cat6_orig.jpg', 'demo/cat6_crop.jpg', 25.0410, 121.5230, 15, 'gps', now() - interval '8 days', true),
  ('10000000-000a-4000-8000-000000000010', '00000000-000a-4000-8000-000000000010', null, 'cat', 'confirmed', 'field', 'demo/cat7_orig.jpg', 'demo/cat7_crop.jpg', 25.0480, 121.5150, 10, 'gps', now() - interval '9 days', true)
on conflict (id) do nothing;
