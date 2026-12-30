-- animal_embeddings：每隻動物的多張向量（只存審核通過的照片）
-- 對應 TASK §4 與補充決定 6

create table animal_embeddings (
  id               uuid        primary key default gen_random_uuid(),
  animal_id        uuid        not null references animals(id) on delete cascade,
  sighting_id      uuid        not null references sightings(id) on delete cascade,
  embedding        vector(512) not null,
  embedding_version text       not null,
  quality_score    real        not null default 0,
  created_at       timestamptz not null default now(),
  unique (sighting_id, embedding_version)
);

-- HNSW cosine 索引（查詢用）
create index animal_embeddings_hnsw
  on animal_embeddings
  using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 64);

-- 複合索引（依動物＋版本快速查詢）
create index animal_embeddings_animal_version
  on animal_embeddings (animal_id, embedding_version);

-- RLS：前端完全不能讀寫，只有 service role 可存取
alter table animal_embeddings enable row level security;
-- 刻意不建任何 authenticated 的 SELECT policy

-- ── 觸發器：每隻動物每個版本最多保留 20 筆（淘汰品質最低的）────────────────
create or replace function enforce_max_embeddings_per_animal()
returns trigger language plpgsql as $$
begin
  delete from animal_embeddings
  where id in (
    select id from animal_embeddings
    where animal_id = new.animal_id
      and embedding_version = new.embedding_version
    order by quality_score desc
    offset 20
  );
  return new;
end;
$$;

create trigger animal_embeddings_max_20
after insert on animal_embeddings
for each row execute function enforce_max_embeddings_per_animal();

-- ── 觸發器：sighting 狀態變為 rejected/detached 時同步刪除向量 ───────────────
create or replace function sync_animal_embeddings_on_sighting_status()
returns trigger language plpgsql as $$
begin
  if new.status in ('rejected', 'detached') and old.status not in ('rejected', 'detached') then
    delete from animal_embeddings where sighting_id = new.id;
  end if;
  return new;
end;
$$;

create trigger animal_embeddings_sync_status
after update of status on sightings
for each row execute function sync_animal_embeddings_on_sighting_status();
