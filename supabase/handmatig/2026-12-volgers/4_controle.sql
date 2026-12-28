-- Stap 4a. Verwacht per account 126 dagen (7 juli t/m 9 november). Het verschil tussen de groei
-- in november volgens de standen en volgens 'erbij min eraf' moet klein zijn (hooguit 10).
select d.location_id, count(d.followers_meta) as dagen, min(d.day) filter (where d.followers_meta is not null) as van,
  max(d.followers_meta) filter (where d.day = date '2026-10-31') as eind_oktober,
  max(d.followers_total) filter (where d.day = date '2026-11-30') as eind_november,
  max(d.followers_total) filter (where d.day = date '2026-11-30') - max(d.followers_meta) filter (where d.day = date '2026-10-31')
    - sum(coalesce(d.follows, 0) - coalesce(d.unfollows, 0)) filter (where d.day between date '2026-11-01' and date '2026-11-30') as verschil
from public.account_daily d where d.platform = 'instagram' group by 1 order by 1;
-- Stap 4b. Moet 0 zijn: niets anders dan followers_meta is gewijzigd ten opzichte van de back-up.
select count(*) as gewijzigd from public.account_daily d join backup.account_daily_20261222 b using (account_id, day)
where d.day < date '2026-12-17' and to_jsonb(d) - 'followers_meta' is distinct from to_jsonb(b);
