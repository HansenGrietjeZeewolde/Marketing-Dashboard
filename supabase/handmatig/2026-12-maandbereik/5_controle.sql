-- Stap 5. klopt moet overal true zijn (verwacht: Meta Business Suite, okt/nov 2026, en de
-- proefronde van 22 december 2026). dagcijfers_gewijzigd telt oude dagen die anders zijn dan
-- in de back-up en moet 0 zijn; de laatste 5 dagen ververst meta-sync zelf.
with verwacht(l, m, r) as (values
  ('hg', date '2026-11-01', 79204), ('kbb', '2026-11-01', 10574), ('bb', '2026-11-01', 2788), ('hbvp', '2026-11-01', 1053),
  ('hg', '2026-10-01', 54384), ('kbb', '2026-10-01', 15029), ('bb', '2026-10-01', 9366), ('hbvp', '2026-10-01', 6338),
  ('hg', '2025-01-01', 91026), ('kbb', '2025-01-01', 2204), ('hbvp', '2025-01-01', 13))
select v.l, v.m, v.r as verwacht, t.reach, t.reach is not distinct from v.r as klopt
from verwacht v left join public.account_month_totals t on t.location_id = v.l and t.month = v.m and t.platform = 'instagram'
order by v.m, v.l;

select count(*) as dagcijfers_gewijzigd
from backup.account_daily_20261222 b left join public.account_daily d using (account_id, day)
where b.platform = 'instagram' and b.day < date '2026-12-17'
  and (d.views, d.reach, d.total_interactions) is distinct from (b.views, b.reach, b.total_interactions);
