-- 全台 Demo 資料擴充
-- 新增 7 個城市的浪浪目擊紀錄與合作機構
-- 清除：DELETE FROM animals WHERE is_demo = true;

-- ── 合作機構（全台各城市）────────────────────────────────────────
insert into organizations (id, name, org_type, address, lat, lng, phone, status, is_demo)
values
  -- 新北市
  ('20000000-0010-4000-8000-000000000010',
   '新北市動物保護防疫處',
   'gov_dept',
   '新北市板橋區中正路10號',
   25.0117, 121.4642,
   '02-2960-3456',
   'approved', true),
  -- 台中
  ('20000000-0011-4000-8000-000000000011',
   '台中市動物之家',
   'shelter',
   '台中市南區工學路99號',
   24.1265, 120.6692,
   '04-2275-6900',
   'approved', true),
  ('20000000-0012-4000-8000-000000000012',
   '全民動物醫院',
   'vet_hospital',
   '台中市西屯區台灣大道四段939號',
   24.1636, 120.6469,
   '04-2358-7799',
   'approved', true),
  -- 台南
  ('20000000-0013-4000-8000-000000000013',
   '台南市動物防疫保護處',
   'gov_dept',
   '台南市北區長北街101號',
   23.0126, 120.2065,
   '06-213-7111',
   'approved', true),
  -- 高雄
  ('20000000-0014-4000-8000-000000000014',
   '高雄市動物保護處',
   'gov_dept',
   '高雄市鳥松區鳥松里翠屏路24號',
   22.6680, 120.3568,
   '07-746-1098',
   'approved', true),
  ('20000000-0015-4000-8000-000000000015',
   '台灣動物緊急救援協會高雄辦公室',
   'ngo',
   '高雄市左營區博愛二路198號',
   22.6889, 120.2976,
   '07-558-6688',
   'approved', true),
  -- 新竹
  ('20000000-0016-4000-8000-000000000016',
   '新竹市動物收容所',
   'shelter',
   '新竹市東區天府路二段85號',
   24.7949, 121.0150,
   '03-520-0570',
   'approved', true),
  -- 花蓮
  ('20000000-0017-4000-8000-000000000017',
   '花蓮縣動物防疫所',
   'gov_dept',
   '花蓮縣花蓮市中山路371號',
   23.9888, 121.6058,
   '03-823-1750',
   'approved', true)
on conflict (id) do nothing;

-- ── Demo 動物（全台分佈，每城市 4~5 隻）──────────────────────────
insert into animals (id, species, name, status, coat_color, coat_pattern, body_size, ear_shape, ear_notch, sex, neuter_status, is_demo)
values
  -- 新北市（板橋/中和）
  ('00000000-0030-4000-8000-000000000030', 'cat', '阿福', 'active', '黃', '單色', '中', '立耳', 'right', 'male', 'confirmed_neutered', true),
  ('00000000-0031-4000-8000-000000000031', 'cat', null, 'active', '黑', '單色', '中', '立耳', 'left', 'unknown', 'confirmed_neutered', true),
  ('00000000-0032-4000-8000-000000000032', 'dog', null, 'active', '黃棕', '雙色', '大', '垂耳', 'none', 'female', 'possibly_intact', true),
  ('00000000-0033-4000-8000-000000000033', 'cat', '小咖', 'active', '棕', '單色', '小', '立耳', 'right', 'female', 'confirmed_neutered', true),
  -- 台中
  ('00000000-0034-4000-8000-000000000034', 'cat', null, 'active', '三花', '三花', '小', '立耳', 'right', 'female', 'confirmed_neutered', true),
  ('00000000-0035-4000-8000-000000000035', 'cat', '中中', 'active', '虎斑', '虎斑', '中', '立耳', 'none', 'male', 'possibly_intact', true),
  ('00000000-0036-4000-8000-000000000036', 'dog', '大黑', 'active', '黑', '單色', '大', '立耳', 'left', 'male', 'confirmed_neutered', true),
  ('00000000-0037-4000-8000-000000000037', 'cat', null, 'provisional', '白', '單色', '小', '立耳', 'none', 'unknown', 'unknown', true),
  -- 台南
  ('00000000-0038-4000-8000-000000000038', 'cat', '南仔', 'active', '橘', '單色', '中', '立耳', 'right', 'male', 'confirmed_neutered', true),
  ('00000000-0039-4000-8000-000000000039', 'cat', null, 'active', '玳瑁', '玳瑁', '小', '立耳', 'left', 'female', 'confirmed_neutered', true),
  ('00000000-003a-4000-8000-000000000040', 'dog', null, 'active', '黃', '單色', '中', '垂耳', 'none', 'male', 'possibly_intact', true),
  ('00000000-003b-4000-8000-000000000041', 'cat', '府城貓', 'active', '灰', '單色', '中', '立耳', 'right', 'unknown', 'confirmed_neutered', true),
  -- 高雄
  ('00000000-003c-4000-8000-000000000042', 'cat', '港仔', 'active', '黑白', '雙色', '中', '立耳', 'right', 'male', 'confirmed_neutered', true),
  ('00000000-003d-4000-8000-000000000043', 'cat', null, 'active', '三花', '三花', '小', '立耳', 'left', 'female', 'confirmed_neutered', true),
  ('00000000-003e-4000-8000-000000000044', 'dog', '雄雄', 'active', '棕', '單色', '大', '立耳', 'none', 'male', 'confirmed_neutered', true),
  ('00000000-003f-4000-8000-000000000045', 'cat', null, 'active', '白', '單色', '中', '立耳', 'none', 'female', 'possibly_intact', true),
  -- 新竹
  ('00000000-0040-4000-8000-000000000046', 'cat', '風城貓', 'active', '虎斑', '虎斑', '中', '立耳', 'right', 'male', 'confirmed_neutered', true),
  ('00000000-0041-4000-8000-000000000047', 'cat', null, 'active', '黑', '單色', '小', '立耳', 'left', 'female', 'confirmed_neutered', true),
  ('00000000-0042-4000-8000-000000000048', 'dog', null, 'active', '白黑', '雙色', '小', '垂耳', 'none', 'female', 'unknown', true),
  -- 花蓮
  ('00000000-0043-4000-8000-000000000049', 'cat', '花花', 'active', '三花', '三花', '小', '立耳', 'right', 'female', 'confirmed_neutered', true),
  ('00000000-0044-4000-8000-000000000050', 'cat', null, 'active', '橘', '單色', '中', '立耳', 'none', 'male', 'possibly_intact', true),
  ('00000000-0045-4000-8000-000000000051', 'dog', '東東', 'active', '黃棕', '雙色', '大', '垂耳', 'left', 'male', 'confirmed_neutered', true),
  -- 台東
  ('00000000-0046-4000-8000-000000000052', 'cat', '海貓', 'active', '灰', '單色', '中', '立耳', 'right', 'male', 'confirmed_neutered', true),
  ('00000000-0047-4000-8000-000000000053', 'cat', null, 'active', '黑白', '雙色', '小', '立耳', 'none', 'female', 'unknown', true),
  ('00000000-0048-4000-8000-000000000054', 'dog', null, 'active', '黑', '單色', '大', '立耳', 'left', 'male', 'confirmed_neutered', true)
on conflict (id) do nothing;

-- ── Demo 目擊（與動物對應，分佈全台）────────────────────────────
insert into sightings (id, animal_id, user_id, species, status, kind, photo_path, crop_path, lat, lng, accuracy_m, location_source, taken_at, is_demo)
values
  -- 新北市板橋 / 中和
  ('10000000-0030-4000-8000-000000000030', '00000000-0030-4000-8000-000000000030', null, 'cat', 'confirmed', 'field', 'demo/cat_ntpc1.jpg', 'demo/cat_ntpc1_crop.jpg', 25.0152, 121.4635, 10, 'gps', now() - interval '5 days', true),
  ('10000000-0031-4000-8000-000000000031', '00000000-0031-4000-8000-000000000031', null, 'cat', 'confirmed', 'field', 'demo/cat_ntpc2.jpg', 'demo/cat_ntpc2_crop.jpg', 24.9980, 121.4895, 15, 'gps', now() - interval '8 days', true),
  ('10000000-0032-4000-8000-000000000032', '00000000-0032-4000-8000-000000000032', null, 'dog', 'confirmed', 'field', 'demo/dog_ntpc1.jpg', 'demo/dog_ntpc1_crop.jpg', 25.0280, 121.4760, 20, 'gps', now() - interval '3 days', true),
  ('10000000-0033-4000-8000-000000000033', '00000000-0033-4000-8000-000000000033', null, 'cat', 'confirmed', 'field', 'demo/cat_ntpc3.jpg', 'demo/cat_ntpc3_crop.jpg', 25.0220, 121.4700, 12, 'gps', now() - interval '12 days', true),
  -- 台中市區
  ('10000000-0034-4000-8000-000000000034', '00000000-0034-4000-8000-000000000034', null, 'cat', 'confirmed', 'field', 'demo/cat_tc1.jpg', 'demo/cat_tc1_crop.jpg', 24.1468, 120.6771, 10, 'gps', now() - interval '7 days', true),
  ('10000000-0035-4000-8000-000000000035', '00000000-0035-4000-8000-000000000035', null, 'cat', 'confirmed', 'field', 'demo/cat_tc2.jpg', 'demo/cat_tc2_crop.jpg', 24.1348, 120.6540, 15, 'gps', now() - interval '4 days', true),
  ('10000000-0036-4000-8000-000000000036', '00000000-0036-4000-8000-000000000036', null, 'dog', 'confirmed', 'field', 'demo/dog_tc1.jpg', 'demo/dog_tc1_crop.jpg', 24.1538, 120.6465, 25, 'gps', now() - interval '10 days', true),
  ('10000000-0037-4000-8000-000000000037', '00000000-0037-4000-8000-000000000037', null, 'cat', 'confirmed', 'field', 'demo/cat_tc3.jpg', 'demo/cat_tc3_crop.jpg', 24.1618, 120.6692, 18, 'gps', now() - interval '2 days', true),
  -- 台南市區
  ('10000000-0038-4000-8000-000000000038', '00000000-0038-4000-8000-000000000038', null, 'cat', 'confirmed', 'field', 'demo/cat_tn1.jpg', 'demo/cat_tn1_crop.jpg', 23.0088, 120.2024, 10, 'gps', now() - interval '6 days', true),
  ('10000000-0039-4000-8000-000000000039', '00000000-0039-4000-8000-000000000039', null, 'cat', 'confirmed', 'field', 'demo/cat_tn2.jpg', 'demo/cat_tn2_crop.jpg', 22.9980, 120.1952, 12, 'gps', now() - interval '9 days', true),
  ('10000000-003a-4000-8000-000000000040', '00000000-003a-4000-8000-000000000040', null, 'dog', 'confirmed', 'field', 'demo/dog_tn1.jpg', 'demo/dog_tn1_crop.jpg', 23.0205, 120.2140, 20, 'gps', now() - interval '14 days', true),
  ('10000000-003b-4000-8000-000000000041', '00000000-003b-4000-8000-000000000041', null, 'cat', 'confirmed', 'field', 'demo/cat_tn3.jpg', 'demo/cat_tn3_crop.jpg', 23.0340, 120.1878, 15, 'gps', now() - interval '1 days', true),
  -- 高雄市區
  ('10000000-003c-4000-8000-000000000042', '00000000-003c-4000-8000-000000000042', null, 'cat', 'confirmed', 'field', 'demo/cat_kh1.jpg', 'demo/cat_kh1_crop.jpg', 22.6273, 120.3014, 10, 'gps', now() - interval '5 days', true),
  ('10000000-003d-4000-8000-000000000043', '00000000-003d-4000-8000-000000000043', null, 'cat', 'confirmed', 'field', 'demo/cat_kh2.jpg', 'demo/cat_kh2_crop.jpg', 22.6478, 120.3290, 12, 'gps', now() - interval '11 days', true),
  ('10000000-003e-4000-8000-000000000044', '00000000-003e-4000-8000-000000000044', null, 'dog', 'confirmed', 'field', 'demo/dog_kh1.jpg', 'demo/dog_kh1_crop.jpg', 22.6362, 120.3155, 30, 'gps', now() - interval '3 days', true),
  ('10000000-003f-4000-8000-000000000045', '00000000-003f-4000-8000-000000000045', null, 'cat', 'confirmed', 'field', 'demo/cat_kh3.jpg', 'demo/cat_kh3_crop.jpg', 22.6558, 120.2978, 20, 'gps', now() - interval '16 days', true),
  -- 新竹市
  ('10000000-0040-4000-8000-000000000046', '00000000-0040-4000-8000-000000000046', null, 'cat', 'confirmed', 'field', 'demo/cat_hc1.jpg', 'demo/cat_hc1_crop.jpg', 24.8138, 120.9675, 10, 'gps', now() - interval '7 days', true),
  ('10000000-0041-4000-8000-000000000047', '00000000-0041-4000-8000-000000000047', null, 'cat', 'confirmed', 'field', 'demo/cat_hc2.jpg', 'demo/cat_hc2_crop.jpg', 24.7985, 120.9820, 15, 'gps', now() - interval '4 days', true),
  ('10000000-0042-4000-8000-000000000048', '00000000-0042-4000-8000-000000000048', null, 'dog', 'confirmed', 'field', 'demo/dog_hc1.jpg', 'demo/dog_hc1_crop.jpg', 24.8068, 120.9748, 22, 'gps', now() - interval '20 days', true),
  -- 花蓮市
  ('10000000-0043-4000-8000-000000000049', '00000000-0043-4000-8000-000000000049', null, 'cat', 'confirmed', 'field', 'demo/cat_hl1.jpg', 'demo/cat_hl1_crop.jpg', 23.9871, 121.6012, 10, 'gps', now() - interval '5 days', true),
  ('10000000-0044-4000-8000-000000000050', '00000000-0044-4000-8000-000000000050', null, 'cat', 'confirmed', 'field', 'demo/cat_hl2.jpg', 'demo/cat_hl2_crop.jpg', 23.9755, 121.5918, 15, 'gps', now() - interval '13 days', true),
  ('10000000-0045-4000-8000-000000000051', '00000000-0045-4000-8000-000000000051', null, 'dog', 'confirmed', 'field', 'demo/dog_hl1.jpg', 'demo/dog_hl1_crop.jpg', 24.0012, 121.6088, 25, 'gps', now() - interval '8 days', true),
  -- 台東市
  ('10000000-0046-4000-8000-000000000052', '00000000-0046-4000-8000-000000000052', null, 'cat', 'confirmed', 'field', 'demo/cat_tt1.jpg', 'demo/cat_tt1_crop.jpg', 22.7558, 121.1444, 10, 'gps', now() - interval '6 days', true),
  ('10000000-0047-4000-8000-000000000053', '00000000-0047-4000-8000-000000000053', null, 'cat', 'confirmed', 'field', 'demo/cat_tt2.jpg', 'demo/cat_tt2_crop.jpg', 22.7482, 121.1520, 15, 'gps', now() - interval '10 days', true),
  ('10000000-0048-4000-8000-000000000054', '00000000-0048-4000-8000-000000000054', null, 'dog', 'confirmed', 'field', 'demo/dog_tt1.jpg', 'demo/dog_tt1_crop.jpg', 22.7612, 121.1368, 20, 'gps', now() - interval '15 days', true)
on conflict (id) do nothing;
