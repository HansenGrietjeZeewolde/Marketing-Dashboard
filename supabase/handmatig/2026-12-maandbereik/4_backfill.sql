-- Stap 4, na de migratie account_month_totals en het plaatsen van meta-maandbereik.
-- 24 maanden x 4 accounts = 96 leesverzoeken bij Meta, in twee delen. Mag vaker draaien.
select net.http_post(
  url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-maandbereik',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
  body := jsonb_build_object('months', deel), timeout_milliseconds := 150000) as verzoek
from (values
  ('["2025-01","2025-02","2025-03","2025-04","2025-05","2025-06","2025-07","2025-08","2025-09","2025-10","2025-11","2025-12"]'::jsonb),
  ('["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"]'::jsonb)) d(deel);
