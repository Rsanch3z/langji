-- 地點優先比對 function（SPEC 5.3.1）
-- 先找附近（p_nearby_deg 範圍內）同種動物，依相似度排序取前 5
-- 不足 5 隻時用全區補滿，補入的候選標記 nearby = false

create or replace function find_candidates(
  p_sighting_id  uuid,
  p_species      text,
  p_embedding    vector(512),
  p_model_version text,
  p_lat          double precision,
  p_lng          double precision,
  p_nearby_deg   double precision
)
returns table (
  animal_id  uuid,
  similarity real,
  nearby     boolean
)
language sql stable
as $$
  with nearby_animals as (
    select
      a.id as animal_id,
      max(1 - (e.embedding <=> p_embedding))::real as similarity,
      true as nearby
    from embeddings e
    join sightings s on s.id = e.sighting_id
    join animals a on a.id = s.animal_id
    where s.status = 'confirmed'
      and s.kind = 'field'
      and a.status in ('provisional', 'active')
      and a.species = p_species
      and e.model_version = p_model_version
      and s.id <> p_sighting_id
      and abs(s.lat - p_lat) <= p_nearby_deg
      and abs(s.lng - p_lng) <= p_nearby_deg
    group by a.id
    order by similarity desc
    limit 5
  ),
  far_animals as (
    select
      a.id as animal_id,
      max(1 - (e.embedding <=> p_embedding))::real as similarity,
      false as nearby
    from embeddings e
    join sightings s on s.id = e.sighting_id
    join animals a on a.id = s.animal_id
    where s.status = 'confirmed'
      and s.kind = 'field'
      and a.status in ('provisional', 'active')
      and a.species = p_species
      and e.model_version = p_model_version
      and s.id <> p_sighting_id
      and a.id not in (select animal_id from nearby_animals)
    group by a.id
    order by similarity desc
    limit (5 - (select count(*) from nearby_animals))
  )
  select * from nearby_animals
  union all
  select * from far_animals
  order by nearby desc, similarity desc
  limit 5;
$$;
