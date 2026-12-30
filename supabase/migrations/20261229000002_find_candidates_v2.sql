-- find_candidates_v2：使用 animal_embeddings 表，Haversine 實際距離篩選
-- 對應 TASK §4 補充決定 4（地點篩選改用實際距離）

-- ── Haversine 距離（公尺）────────────────────────────────────────────────────
create or replace function haversine_m(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
)
returns double precision
language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians((lat2 - lat1) / 2.0)), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) *
    power(sin(radians((lng2 - lng1) / 2.0)), 2)
  ))
$$;

-- ── find_candidates_v2 ───────────────────────────────────────────────────────
-- p_nearby_m：500（貓）或 2000（狗），單位公尺
-- p_aggregation：'max'（預設）或 'top3_mean'
create or replace function find_candidates_v2(
  p_sighting_id      uuid,
  p_species          text,
  p_embedding        vector(512),
  p_embedding_version text,
  p_lat              double precision,
  p_lng              double precision,
  p_nearby_m         double precision,
  p_aggregation      text default 'max',
  p_limit            int  default 5
)
returns table (
  animal_id  uuid,
  similarity real,
  nearby     boolean
)
language plpgsql stable as $$
declare
  v_nearby_count int;
begin
  return query
  with
  -- 在範圍內有過確認目擊的動物集合（Haversine 實際距離）
  nearby_set as (
    select distinct ae.animal_id
    from animal_embeddings ae
    join animals a   on a.id  = ae.animal_id
    join sightings s on s.id  = ae.sighting_id
    where ae.embedding_version = p_embedding_version
      and a.species             = p_species
      and haversine_m(p_lat, p_lng, s.lat, s.lng) <= p_nearby_m
  ),
  -- 每個候選動物的每筆向量相似度（附排名，供 top3_mean 用）
  base_sims as (
    select
      ae.animal_id,
      (1.0 - (p_embedding <=> ae.embedding))::real as sim,
      row_number() over (
        partition by ae.animal_id
        order by p_embedding <=> ae.embedding asc
      ) as rn
    from animal_embeddings ae
    join animals a on a.id = ae.animal_id
    where ae.embedding_version = p_embedding_version
      and a.species             = p_species
      and a.status              in ('provisional', 'active')
      and ae.sighting_id        <> p_sighting_id
  ),
  -- 彙整每隻動物的最終分數
  agg_sims as (
    select
      animal_id,
      case
        when p_aggregation = 'top3_mean'
          then avg(sim) filter (where rn <= 3)
        else max(sim)
      end::real as similarity
    from base_sims
    group by animal_id
  ),
  -- 附加 nearby 旗標，依 nearby desc, similarity desc 排序
  scored as (
    select
      agg.animal_id,
      agg.similarity,
      (agg.animal_id in (select animal_id from nearby_set)) as nearby
    from agg_sims agg
  ),
  nearby_results as (
    select * from scored
    where nearby = true
    order by similarity desc
    limit p_limit
  ),
  far_results as (
    select * from scored
    where nearby = false
      and animal_id not in (select animal_id from nearby_results)
    order by similarity desc
    limit greatest(0, p_limit - (select count(*)::int from nearby_results))
  )
  select * from nearby_results
  union all
  select * from far_results
  order by nearby desc, similarity desc
  limit p_limit;
end;
$$;
