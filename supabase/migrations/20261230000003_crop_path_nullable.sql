-- AI 不一定每次都能回傳裁切圖（例如低品質、網路中斷），
-- 允許 crop_path 為 NULL，待裁切圖上傳後再 UPDATE。
alter table sightings alter column crop_path drop not null;
