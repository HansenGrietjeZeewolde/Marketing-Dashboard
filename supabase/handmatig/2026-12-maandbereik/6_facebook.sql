-- Uniek Facebook-bereik, mei 2025 t/m nu. Eerst de nieuwe versie van meta-maandbereik plaatsen.
-- Stap 1. Kopie van de tabel zoals hij nu is (alleen Instagram).
create table backup.account_month_totals_voor_facebook as table public.account_month_totals;
revoke all on backup.account_month_totals_voor_facebook from public, anon, authenticated;

-- Stap 2. 20 maanden x 4 pagina's = 80 leesverzoeken, in twee delen.
select net.http_post(
  url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-maandbereik',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
  body := jsonb_build_object('platform', 'facebook', 'months', deel), timeout_milliseconds := 150000) as verzoek
from (values
  ('["2025-05","2025-06","2025-07","2025-08","2025-09","2025-10","2025-11","2025-12"]'::jsonb),
  ('["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"]'::jsonb)) d(deel);

-- Stap 3. Controle tegen Meta Business Suite: klopt moet overal true zijn.
with verwacht(l, m, r) as (values
  ('hg', date '2026-11-01', 182942), ('kbb', '2026-11-01', 26115), ('bb', '2026-11-01', 959), ('hbvp', '2026-11-01', 41),
  ('hg', '2026-10-01', 187417), ('kbb', '2026-10-01', 42471), ('bb', '2026-10-01', 879), ('hbvp', '2026-10-01', 11954))
select v.*, t.reach, t.reach is not distinct from v.r as klopt
from verwacht v left join public.account_month_totals t on t.location_id = v.l and t.month = v.m and t.platform = 'facebook'
order by v.m, v.l;

-- Terugdraaien:
--   delete from public.account_month_totals where platform = 'facebook';
--   en de vorige versie van meta-maandbereik terugplaatsen (commit 503beba).
