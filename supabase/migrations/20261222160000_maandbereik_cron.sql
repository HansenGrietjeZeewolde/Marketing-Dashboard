-- Uitgevoerd op 22 december 2026, na de backfill (supabase/handmatig/2026-12-maandbereik).
-- Elke dag 09:45 UTC: uniek bereik van de vorige en de lopende maand. Een dag van Meta
-- eindigt om 07:00 of 08:00 UTC, dus gisteren is dan compleet.
select cron.schedule('meta-maandbereik-dagelijks', '45 9 * * *', $job$
  select net.http_post(
    url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-maandbereik',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$job$);
