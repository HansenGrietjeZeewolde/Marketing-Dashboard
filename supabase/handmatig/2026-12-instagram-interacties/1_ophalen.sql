-- Nieuwe Instagram-telling, september 2025 t/m nu. Eerst migratie 20261222230000 uitvoeren en
-- daarna de nieuwe versie van meta-maandbereik plaatsen (in die volgorde).
-- Stap 1. Kopieën vooraf (gedaan op 22 december 2026).
create table backup.account_month_totals_voor_interacties as table public.account_month_totals;
create table backup.account_daily_voor_interacties as select account_id, day, total_interactions from public.account_daily;
revoke all on backup.account_month_totals_voor_interacties, backup.account_daily_voor_interacties from public, anon, authenticated;

-- Stap 2. 16 maanden x 4 accounts = 64 leesverzoeken, in twee delen. Schrijft ook het bereik van
-- die maanden opnieuw; dat hoort gelijk te blijven (zie controle).
select net.http_post(
  url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-maandbereik',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
  body := jsonb_build_object('platform', 'instagram', 'months', deel), timeout_milliseconds := 150000) as verzoek
from (values
  ('["2025-09","2025-10","2025-11","2025-12","2026-01","2026-02","2026-03","2026-04"]'::jsonb),
  ('["2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"]'::jsonb)) d(deel);
