-- sightings 加入品質記錄欄位，不管有沒有通過門檻都記錄，供之後校正門檻用
-- 對應 TASK §2

alter table sightings
  add column if not exists quality_confidence  real,
  add column if not exists quality_box_min_px  real,
  add column if not exists quality_blur        real;
