-- Uitgevoerd op 22 december 2026. 20 november 2026, Instagram: alleen weergaven en bereik, zoals Meta ze op
-- 22 december gaf. total_interactions en alle andere kolommen blijven staan.
create table backup.account_daily_20261120 as
  select * from public.account_daily where day = date '2026-11-20' and platform = 'instagram';
revoke all on backup.account_daily_20261120 from public, anon, authenticated;

with nieuw(l, views, reach, volgers, anderen) as (values
  ('hg', 12821, 6172, 3466, 2573), ('kbb', 1630, 985, 544, 455), ('bb', 492, 326, 146, 179), ('hbvp', 51, 37, 1, 36))
update public.account_daily d
set views = n.views, reach = n.reach, reach_followers = n.volgers, reach_non_followers = n.anderen
from nieuw n where d.location_id = n.l and d.platform = 'instagram' and d.day = date '2026-11-20';

-- Controle: weergaven november, test 465.137 / 39.523 / 19.211 / 1.963; interacties ongewijzigd.
select d.location_id, sum(d.views) as weergaven_nov,
  bool_and(d.total_interactions is not distinct from coalesce(b.total_interactions, d.total_interactions)) as interacties_gelijk
from public.account_daily d left join backup.account_daily_20261120 b using (account_id, day)
where d.platform = 'instagram' and d.day between '2026-11-01' and '2026-11-30' group by 1;

-- Terugdraaien:
--   update public.account_daily d set views = b.views, reach = b.reach, reach_followers = b.reach_followers,
--     reach_non_followers = b.reach_non_followers from backup.account_daily_20261120 b
--   where d.account_id = b.account_id and d.day = b.day;
