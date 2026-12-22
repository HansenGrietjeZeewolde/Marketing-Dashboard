-- Volgorde: migratie 20261222240000, functie meta-facebook-interacties plaatsen (verify_jwt uit),
-- proef, opslaan, controle, en pas daarna de cron (20261222250000).
-- Steeds minstens een uur tussen twee rondes: uurlimiet van Meta (#4).

-- Stap 1. Proef zonder opslaan. Vervang daarna MAANDEN en PROEF voor het opslaan:
--   ronde 1  ["2025-11","2026-10","2026-11"]           proef true
--   ronde 2  ["2025-09","2025-10","2025-11","2025-12"]  proef false
--   ronde 3  ["2026-01","2026-02","2026-03","2026-04"]  proef false
--   ronde 4  ["2026-05","2026-06","2026-07","2026-08"]  proef false
--   ronde 5  ["2026-09","2026-10","2026-11","2026-12"]  proef false
select net.http_post(
  url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-facebook-interacties',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
  body := jsonb_build_object('months', 'MAANDEN'::jsonb, 'proef', PROEF), timeout_milliseconds := 150000) as verzoek;

-- Stap 2. Controle: berekend tegen Business Suite (oktober hg is daar afgerond: 1,7 duizend).
with meta(l, m, n) as (values
  ('hg', date '2025-11-01', 4753), ('kbb', '2025-11-01', 149), ('bb', '2025-11-01', 2), ('hbvp', '2025-11-01', 2),
  ('hg', '2026-10-01', 1700), ('kbb', '2026-10-01', 265), ('bb', '2026-10-01', 28), ('hbvp', '2026-10-01', 39),
  ('hg', '2026-11-01', 1968), ('kbb', '2026-11-01', 132), ('bb', '2026-11-01', 11), ('hbvp', '2026-11-01', 0))
select v.*, t.interactions_calc, round(100.0 * t.interactions_calc / nullif(v.n, 0) - 100) as verschil_pct
from meta v left join public.account_month_totals t on t.location_id = v.l and t.month = v.m and t.platform = 'facebook'
order by v.m, v.l;

-- Terugdraaien: cron uitzetten, functie verwijderen, dan
--   alter table public.account_month_totals drop column interactions_calc;
--   drop function public.fb_ad_comments_saves(text, date, date);
