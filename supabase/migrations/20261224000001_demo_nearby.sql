-- Demo 動物：NCCU 附近（木柵）+ 大安區，供本地測試驗證圓圈標記
-- NCCU 政大: 24.9875, 121.5771 / 木柵動物園: 24.9995, 121.5784 / 大安公園: 25.0263, 121.5361

insert into animals (id, species, name, status, coat_color, coat_pattern, body_size, ear_shape, ear_notch, sex, neuter_status, is_demo)
values
  ('00000000-0070-4000-8000-000000000070', 'cat', '政大橘',  'active', '橘',   '單色', '中', '立耳', 'right', 'male',   'confirmed_neutered', true),
  ('00000000-0071-4000-8000-000000000071', 'cat', null,      'active', '黑白', '雙色', '小', '立耳', 'none',  'female', 'unknown',            true),
  ('00000000-0072-4000-8000-000000000072', 'dog', '動物園狗','active', '棕',   '單色', '大', '垂耳', 'left',  'male',   'confirmed_neutered', true),
  ('00000000-0073-4000-8000-000000000073', 'cat', null,      'active', '三花', '三花', '中', '立耳', 'right', 'female', 'confirmed_neutered', true),
  ('00000000-0074-4000-8000-000000000074', 'dog', '大安狗',  'active', '黃',   '單色', '中', '立耳', 'none',  'male',   'possibly_intact',    true)
on conflict (id) do nothing;

insert into sightings (id, animal_id, user_id, species, status, kind, photo_path, crop_path, lat, lng, accuracy_m, location_source, taken_at, is_demo)
values
  ('10000000-0070-4000-8000-000000000070', '00000000-0070-4000-8000-000000000070', null, 'cat', 'confirmed', 'field', 'demo/cat_sl1.jpg', 'demo/cat_sl1_crop.jpg', 24.9872, 121.5775, 10, 'gps', now() - interval '1 day',   true),
  ('10000000-0071-4000-8000-000000000071', '00000000-0071-4000-8000-000000000071', null, 'cat', 'confirmed', 'field', 'demo/cat_sl2.jpg', 'demo/cat_sl2_crop.jpg', 24.9850, 121.5730, 15, 'gps', now() - interval '3 days',  true),
  ('10000000-0072-4000-8000-000000000072', '00000000-0072-4000-8000-000000000072', null, 'dog', 'confirmed', 'field', 'demo/dog_sl1.jpg', 'demo/dog_sl1_crop.jpg', 24.9995, 121.5784, 20, 'gps', now() - interval '5 days',  true),
  ('10000000-0073-4000-8000-000000000073', '00000000-0073-4000-8000-000000000073', null, 'cat', 'confirmed', 'field', 'demo/cat_sl1.jpg', 'demo/cat_sl1_crop.jpg', 25.0263, 121.5361, 12, 'gps', now() - interval '2 days',  true),
  ('10000000-0074-4000-8000-000000000074', '00000000-0074-4000-8000-000000000074', null, 'dog', 'confirmed', 'field', 'demo/dog_sd1.jpg', 'demo/dog_sd1_crop.jpg', 25.0280, 121.5342, 18, 'gps', now() - interval '4 days',  true)
on conflict (id) do nothing;
