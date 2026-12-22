-- Stap 3. Vervang VAN en TOT door de nummers uit stap 2. De datum van end_time is de dag waar
-- de stand bij hoort. Vult alleen followers_meta, en alleen op dagen zonder eigen stand.
with antwoord as materialized (
  select content::jsonb as j from net._http_response where id between VAN and TOT and status_code = 200),
stand as (
  select distinct on (1, 2) split_part(m->>'id', '/', 1) as external_id, left(v->>'end_time', 10)::date as day, (v->>'value')::int as n
  from antwoord, jsonb_array_elements(j->'data') m, jsonb_array_elements(m->'values') v
  where m->>'name' = 'active_follower_count' and (v->>'value')::int > 0
  order by 1, 2)
update public.account_daily d set followers_meta = s.n
from stand s join public.social_accounts a on a.external_id = s.external_id and a.platform = 'instagram'
where d.account_id = a.id and d.day = s.day and d.day < date '2026-11-10' and d.followers_total is null;
