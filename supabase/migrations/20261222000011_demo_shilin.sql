-- Demo 動物：士林官邸（25.0938, 121.5137）+ 石碇老街（24.9969, 121.6603）
-- 照片為使用者提供的真實現場照

insert into animals (id, species, name, status, coat_color, coat_pattern, body_size, ear_shape, ear_notch, sex, neuter_status, is_demo)
values
  ('00000000-0060-4000-8000-000000000060', 'cat', '官邸貓', 'active', '三花', '三花', '中', '立耳', 'right', 'female', 'confirmed_neutered', true),
  ('00000000-0061-4000-8000-000000000061', 'cat', null,     'active', '橘',   '單色', '中', '立耳', 'none',  'male',   'possibly_intact',    true),
  ('00000000-0062-4000-8000-000000000062', 'dog', null,     'active', '黃棕', '雙色', '大', '垂耳', 'left',  'male',   'confirmed_neutered', true),
  -- 石碇老街
  ('00000000-0063-4000-8000-000000000063', 'dog', '石碇狗', 'active', '棕',   '單色', '大', '立耳', 'none',  'male',   'possibly_intact',    true)
on conflict (id) do nothing;

insert into sightings (id, animal_id, user_id, species, status, kind, photo_path, crop_path, lat, lng, accuracy_m, location_source, taken_at, is_demo)
values
  ('10000000-0060-4000-8000-000000000060', '00000000-0060-4000-8000-000000000060', null, 'cat', 'confirmed', 'field', 'demo/cat_sl1.jpg', 'demo/cat_sl1_crop.jpg', 25.0938, 121.5137, 10, 'gps', now() - interval '4 days',  true),
  ('10000000-0061-4000-8000-000000000061', '00000000-0061-4000-8000-000000000061', null, 'cat', 'confirmed', 'field', 'demo/cat_sl2.jpg', 'demo/cat_sl2_crop.jpg', 25.0925, 121.5150, 15, 'gps', now() - interval '9 days',  true),
  ('10000000-0062-4000-8000-000000000062', '00000000-0062-4000-8000-000000000062', null, 'dog', 'confirmed', 'field', 'demo/dog_sl1.jpg', 'demo/dog_sl1_crop.jpg', 25.0948, 121.5122, 20, 'gps', now() - interval '2 days',  true),
  ('10000000-0063-4000-8000-000000000063', '00000000-0063-4000-8000-000000000063', null, 'dog', 'confirmed', 'field', 'demo/dog_sd1.jpg', 'demo/dog_sd1_crop.jpg', 24.9969, 121.6603, 15, 'gps', now() - interval '6 days',  true)
on conflict (id) do nothing;
