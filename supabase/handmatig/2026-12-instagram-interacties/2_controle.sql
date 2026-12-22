-- Stap 3a. Tegen de metingen van 22 december 2026: klopt moet overal true zijn.
with verwacht(l, m, n) as (values
  ('hg', date '2025-11-01', 6198), ('kbb', '2025-11-01', 595), ('bb', '2025-11-01', 277), ('hbvp', '2025-11-01', 14),
  ('hg', '2026-10-01', 3973), ('kbb', '2026-10-01', 620), ('bb', '2026-10-01', 401), ('hbvp', '2026-10-01', 166),
  ('hg', '2026-11-01', 4627), ('kbb', '2026-11-01', 293), ('bb', '2026-11-01', 321), ('hbvp', '2026-11-01', 8))
select v.*, t.interactions, t.interactions is not distinct from v.n as klopt
from verwacht v left join public.account_month_totals t on t.location_id = v.l and t.month = v.m and t.platform = 'instagram'
order by v.m, v.l;

-- Stap 3b. Gevuld moet 64 zijn; de andere twee 0 (december loopt nog en telt niet mee).
select count(*) filter (where t.interactions is not null) as gevuld,
  count(*) filter (where t.reach is distinct from b.reach and t.month < date '2026-12-01') as bereik_gewijzigd,
  (select count(*) from public.account_daily d join backup.account_daily_voor_interacties o using (account_id, day)
    where d.total_interactions is distinct from o.total_interactions) as oude_interacties_gewijzigd
from public.account_month_totals t left join backup.account_month_totals_voor_interacties b using (account_id, month);

-- Terugdraaien: eerst de vorige versie van meta-maandbereik terugplaatsen (commit 4e6b292), dan
--   alter table public.account_month_totals drop column interactions;
