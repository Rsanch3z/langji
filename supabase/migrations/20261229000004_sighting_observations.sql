-- sightings 加拍攝者觀察欄位，供步驟 5 表單降分使用
-- 初始值 null = 未填，不影響分數

alter table sightings
  add column if not exists obs_sex        text check (obs_sex in ('male','female','unknown')),
  add column if not exists obs_ear_notch  text check (obs_ear_notch in ('left','right','none','unclear')),
  add column if not exists obs_coat_color text;
