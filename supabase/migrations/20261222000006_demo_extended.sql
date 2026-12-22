-- 擴充 Demo 資料（SPEC demo 用途）
-- 包含：合作機構地點、更多動物與目擊紀錄
-- 清除方式：DELETE FROM organizations WHERE is_demo = true;

-- ── 合作機構（供地圖顯示）────────────────────────────────────
insert into organizations (id, name, org_type, address, lat, lng, phone, status, is_demo)
values
  ('20000000-0001-4000-8000-000000000001',
   '台北市動物保護處',
   'gov_dept',
   '台北市中正區汀州路三段177號',
   25.0170, 121.5100,
   '02-8791-3064',
   'approved',
   true),
  ('20000000-0002-4000-8000-000000000002',
   '台灣動物緊急救援協會',
   'ngo',
   '台北市大安區信義路四段285號5樓',
   25.0330, 121.5440,
   '02-2706-0588',
   'approved',
   true),
  ('20000000-0003-4000-8000-000000000003',
   '和平動物醫院',
   'vet_hospital',
   '台北市大安區和平東路一段169號',
   25.0260, 121.5320,
   '02-2369-6682',
   'approved',
   true),
  ('20000000-0004-4000-8000-000000000004',
   '仁愛動物醫院',
   'vet_hospital',
   '台北市大安區仁愛路四段27號',
   25.0340, 121.5440,
   '02-2771-1177',
   'approved',
   true),
  ('20000000-0005-4000-8000-000000000005',
   '台北市立動物收容所',
   'shelter',
   '台北市內湖區潭美街底',
   25.0836, 121.5879,
   '02-2659-3122',
   'approved',
   true)
on conflict (id) do nothing;

-- ── 更多 Demo 動物（補充 10 筆，總計 20 隻）───────────────────
insert into animals (id, species, name, status, coat_color, coat_pattern, body_size, ear_shape, ear_notch, sex, neuter_status, is_demo)
values
  ('00000000-0011-4000-8000-000000000011', 'cat',  '阿咪',   'active',      '三花', '三花', '小', '立耳', 'both',    'female', 'confirmed_neutered', true),
  ('00000000-0012-4000-8000-000000000012', 'cat',  '黑白',   'active',      '黑白', '雙色', '中', '立耳', 'left',    'male',   'confirmed_neutered', true),
  ('00000000-0013-4000-8000-000000000013', 'cat',  null,     'active',      '橘',   '單色', '中', '立耳', 'none',    'male',   'possibly_intact',    true),
  ('00000000-0014-4000-8000-000000000014', 'cat',  null,     'active',      '黑',   '單色', '大', '立耳', 'none',    'unknown','unknown',           true),
  ('00000000-0015-4000-8000-000000000015', 'cat',  '小貝',   'active',      '白',   '單色', '小', '立耳', 'right',   'female', 'confirmed_neutered', true),
  ('00000000-0016-4000-8000-000000000016', 'dog',  '黑糖',   'active',      '黑棕', '雙色', '大', '垂耳', 'none',    'male',   'confirmed_neutered', true),
  ('00000000-0017-4000-8000-000000000017', 'dog',  null,     'active',      '黃',   '單色', '中', '立耳', 'none',    'female', 'possibly_intact',    true),
  ('00000000-0018-4000-8000-000000000018', 'dog',  '阿灰',   'active',      '灰',   '單色', '小', '垂耳', 'left',    'male',   'confirmed_neutered', true),
  ('00000000-0019-4000-8000-000000000019', 'cat',  null,     'provisional', '玳瑁', '玳瑁', '小', '立耳', 'none',    'female', 'unknown',           true),
  ('00000000-001a-4000-8000-000000000020', 'cat',  null,     'active',      '虎斑', '虎斑', '中', '立耳', 'right',   'male',   'confirmed_neutered', true)
on conflict (id) do nothing;

-- ── 更多 Demo 目擊（每隻多筆，呈現軌跡感）───────────────────
insert into sightings (id, animal_id, user_id, species, status, kind, photo_path, crop_path, lat, lng, accuracy_m, location_source, taken_at, is_demo)
values
  -- 阿咪（三花，多次目擊）
  ('10000000-0011-4000-8000-000000000011', '00000000-0011-4000-8000-000000000011', null, 'cat', 'confirmed', 'field', 'demo/cat8_orig.jpg',  'demo/cat8_crop.jpg',  25.0333, 121.5290, 8,  'gps', now() - interval '30 days', true),
  ('10000000-0012-4000-8000-000000000012', '00000000-0011-4000-8000-000000000011', null, 'cat', 'confirmed', 'field', 'demo/cat8b_orig.jpg', 'demo/cat8b_crop.jpg', 25.0338, 121.5285, 10, 'gps', now() - interval '15 days', true),
  ('10000000-0013-4000-8000-000000000013', '00000000-0011-4000-8000-000000000011', null, 'cat', 'confirmed', 'field', 'demo/cat8c_orig.jpg', 'demo/cat8c_crop.jpg', 25.0330, 121.5293, 12, 'gps', now() - interval '3 days',  true),
  -- 黑白（兩次目擊）
  ('10000000-0014-4000-8000-000000000014', '00000000-0012-4000-8000-000000000012', null, 'cat', 'confirmed', 'field', 'demo/cat9_orig.jpg',  'demo/cat9_crop.jpg',  25.0405, 121.5365, 15, 'gps', now() - interval '20 days', true),
  ('10000000-0015-4000-8000-000000000015', '00000000-0012-4000-8000-000000000012', null, 'cat', 'confirmed', 'field', 'demo/cat9b_orig.jpg', 'demo/cat9b_crop.jpg', 25.0410, 121.5360, 10, 'gps', now() - interval '5 days',  true),
  -- 橘貓（單次）
  ('10000000-0016-4000-8000-000000000016', '00000000-0013-4000-8000-000000000013', null, 'cat', 'confirmed', 'field', 'demo/cat10_orig.jpg', 'demo/cat10_crop.jpg', 25.0280, 121.5420, 20, 'gps', now() - interval '12 days', true),
  -- 黑貓（單次）
  ('10000000-0017-4000-8000-000000000017', '00000000-0014-4000-8000-000000000014', null, 'cat', 'confirmed', 'field', 'demo/cat11_orig.jpg', 'demo/cat11_crop.jpg', 25.0490, 121.5080, 25, 'gps', now() - interval '8 days',  true),
  -- 小貝（兩次）
  ('10000000-0018-4000-8000-000000000018', '00000000-0015-4000-8000-000000000015', null, 'cat', 'confirmed', 'field', 'demo/cat12_orig.jpg', 'demo/cat12_crop.jpg', 25.0355, 121.5215, 10, 'gps', now() - interval '25 days', true),
  ('10000000-0019-4000-8000-000000000019', '00000000-0015-4000-8000-000000000015', null, 'cat', 'confirmed', 'field', 'demo/cat12b_orig.jpg','demo/cat12b_crop.jpg',25.0360, 121.5218, 8,  'gps', now() - interval '7 days',  true),
  -- 黑糖（大型狗，多次）
  ('10000000-001a-4000-8000-000000000020', '00000000-0016-4000-8000-000000000016', null, 'dog', 'confirmed', 'field', 'demo/dog4_orig.jpg',  'demo/dog4_crop.jpg',  25.0510, 121.5140, 30, 'gps', now() - interval '14 days', true),
  ('10000000-001b-4000-8000-000000000021', '00000000-0016-4000-8000-000000000016', null, 'dog', 'confirmed', 'field', 'demo/dog4b_orig.jpg', 'demo/dog4b_crop.jpg', 25.0505, 121.5145, 20, 'gps', now() - interval '4 days',  true),
  -- 黃狗（單次）
  ('10000000-001c-4000-8000-000000000022', '00000000-0017-4000-8000-000000000017', null, 'dog', 'confirmed', 'field', 'demo/dog5_orig.jpg',  'demo/dog5_crop.jpg',  25.0375, 121.5300, 35, 'gps', now() - interval '9 days',  true),
  -- 阿灰（小灰狗，兩次）
  ('10000000-001d-4000-8000-000000000023', '00000000-0018-4000-8000-000000000018', null, 'dog', 'confirmed', 'field', 'demo/dog6_orig.jpg',  'demo/dog6_crop.jpg',  25.0440, 121.5250, 15, 'gps', now() - interval '18 days', true),
  ('10000000-001e-4000-8000-000000000024', '00000000-0018-4000-8000-000000000018', null, 'dog', 'confirmed', 'field', 'demo/dog6b_orig.jpg', 'demo/dog6b_crop.jpg', 25.0445, 121.5245, 10, 'gps', now() - interval '2 days',  true),
  -- 玳瑁貓（單次，provisional）
  ('10000000-001f-4000-8000-000000000025', '00000000-0019-4000-8000-000000000019', null, 'cat', 'confirmed', 'field', 'demo/cat13_orig.jpg', 'demo/cat13_crop.jpg', 25.0320, 121.5190, 20, 'gps', now() - interval '1 days',  true),
  -- 虎斑貓（單次，confirmed neutered）
  ('10000000-0020-4000-8000-000000000026', '00000000-001a-4000-8000-000000000020', null, 'cat', 'confirmed', 'field', 'demo/cat14_orig.jpg', 'demo/cat14_crop.jpg', 25.0465, 121.5125, 12, 'gps', now() - interval '6 days',  true)
on conflict (id) do nothing;
