-- Demo 動物：內湖碧湖公園（25.0826, 121.5834）
-- 依公園實際格局分布：湖濱步道、九曲橋、山徑入口、公園正門
-- 角色設定參考台北市 TNR 社群記錄的常見類型（橘白、三花、虎斑、黑白、灰）

insert into animals (id, species, name, status, coat_color, coat_pattern, body_size, ear_shape, ear_notch, sex, neuter_status, marks, is_demo)
values
  -- 湖濱步道常客，橘白花公貓，已剪右耳，社區媽媽長期餵養
  ('00000000-0080-4000-8000-000000000080', 'cat', '阿橘',   'active', '橘',   '雙色', '中', '立耳', 'right', 'male',    'confirmed_neutered', '下巴有一小塊白毛',         true),
  -- 九曲橋橋頭三花母貓，已剪左耳，性格親人
  ('00000000-0081-4000-8000-000000000081', 'cat', '橋頭三花','active', '三花', '三花', '中', '立耳', 'left',  'female',  'confirmed_neutered', null,                       true),
  -- 山徑入口虎斑，未剪耳，仍在觀察
  ('00000000-0082-4000-8000-000000000082', 'cat', null,     'active', '灰',   '虎斑', '中', '立耳', 'none',  'male',    'possibly_intact',    '尾巴末端有折傷',           true),
  -- 公園正門附近黑白貓，已剪右耳，與管理員熟識
  ('00000000-0083-4000-8000-000000000083', 'cat', '黑白仔', 'active', '黑白', '雙色', '小', '立耳', 'right', 'male',    'confirmed_neutered', null,                       true),
  -- 湖區南端全灰母貓，未剪耳，警覺性高
  ('00000000-0084-4000-8000-000000000084', 'cat', null,     'active', '灰',   '單色', '小', '立耳', 'none',  'female',  'unknown',            '右眼有輕微眼屎，定期觀察', true),
  -- 停車場邊緣流浪狗，黃棕色中型，常在公園巡邏
  ('00000000-0085-4000-8000-000000000085', 'dog', '公園弟', 'active', '黃棕', '單色', '中', '垂耳', 'none',  'male',    'possibly_intact',    '頸部有舊項圈痕跡',         true)
on conflict (id) do nothing;

-- 目擊紀錄分布在公園各角落
-- 碧湖湖濱步道中段: 25.0821, 121.5841
-- 九曲橋橋頭:       25.0828, 121.5852
-- 山徑入口:         25.0845, 121.5823
-- 公園正門:         25.0814, 121.5833
-- 湖區南端:         25.0808, 121.5847
-- 停車場邊:         25.0817, 121.5820

insert into sightings (id, animal_id, user_id, species, status, kind, photo_path, crop_path, lat, lng, accuracy_m, location_source, taken_at, is_demo)
values
  ('10000000-0080-4000-8000-000000000080', '00000000-0080-4000-8000-000000000080', null, 'cat', 'confirmed', 'field', 'demo/cat_sl1.jpg', 'demo/cat_sl1_crop.jpg', 25.0821, 121.5841, 5,  'gps', now() - interval '1 day',   true),
  ('10000000-0081-4000-8000-000000000081', '00000000-0081-4000-8000-000000000081', null, 'cat', 'confirmed', 'field', 'demo/cat_sl2.jpg', 'demo/cat_sl2_crop.jpg', 25.0828, 121.5852, 8,  'gps', now() - interval '3 days',  true),
  ('10000000-0082-4000-8000-000000000082', '00000000-0082-4000-8000-000000000082', null, 'cat', 'confirmed', 'field', 'demo/cat_sl1.jpg', 'demo/cat_sl1_crop.jpg', 25.0845, 121.5823, 10, 'gps', now() - interval '5 days',  true),
  ('10000000-0083-4000-8000-000000000083', '00000000-0083-4000-8000-000000000083', null, 'cat', 'confirmed', 'field', 'demo/cat_sl2.jpg', 'demo/cat_sl2_crop.jpg', 25.0814, 121.5833, 6,  'gps', now() - interval '2 days',  true),
  ('10000000-0084-4000-8000-000000000084', '00000000-0084-4000-8000-000000000084', null, 'cat', 'confirmed', 'field', 'demo/cat_sl1.jpg', 'demo/cat_sl1_crop.jpg', 25.0808, 121.5847, 12, 'gps', now() - interval '7 days',  true),
  ('10000000-0085-4000-8000-000000000085', '00000000-0085-4000-8000-000000000085', null, 'dog', 'confirmed', 'field', 'demo/dog_sl1.jpg', 'demo/dog_sl1_crop.jpg', 25.0817, 121.5820, 15, 'gps', now() - interval '4 days',  true)
on conflict (id) do nothing;
