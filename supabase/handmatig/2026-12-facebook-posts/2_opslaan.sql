-- Stap 2. Vervang VAN en TOT. Eerst controleren: fouten en meer_paginas moeten 0 zijn.
select count(*) as antwoorden, count(*) filter (where status_code is distinct from 200) as fouten,
  count(*) filter (where status_code = 200 and content::jsonb #> '{paging,next}' is not null) as meer_paginas
from net._http_response where id between VAN and TOT;

-- Stap 3. Opslaan. Een post zonder dit cijfer (metric ontbreekt) wordt overgeslagen, niet 0.
with antwoord as materialized (
  select content::jsonb as j from net._http_response where id between VAN and TOT and status_code = 200),
post as (
  select distinct on (1) p->>'id' as external_id, p #> '{insights,data,0,values,0,value}' as v
  from antwoord, jsonb_array_elements(j->'data') p order by 1)
insert into public.fb_post_activity (post_id, location_id, likes, comments, shares)
select po.id, po.location_id, coalesce((v->>'like')::int, 0), coalesce((v->>'comment')::int, 0), coalesce((v->>'share')::int, 0)
from post join public.posts po on po.platform = 'facebook' and po.external_id = post.external_id
where jsonb_typeof(v) = 'object'
on conflict (post_id) do update set likes = excluded.likes, comments = excluded.comments, shares = excluded.shares, updated_at = now();

-- Stap 4. Controle: hg, 27 november 2026 = 236 (was 219; Business Suite 271).
select po.location_id, po.published_at::date as dag, f.likes + f.comments + f.shares as interacties
from public.fb_post_activity f join public.posts po on po.id = f.post_id
where po.location_id = 'hg' and po.published_at::date = date '2026-11-27';

-- Terugdraaien: drop table public.fb_post_activity; (meta-sync en het dashboard werken ook zonder)
