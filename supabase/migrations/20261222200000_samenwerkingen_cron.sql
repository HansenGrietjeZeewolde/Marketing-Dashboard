-- Uitgevoerd op 22 december 2026. Pas na de eerste ophaalronde (supabase/handmatig/2026-12-samenwerkingen).
-- Elke dag 09:55 UTC. Uitzetten: select cron.unschedule('meta-samenwerkingen-dagelijks');
select cron.schedule('meta-samenwerkingen-dagelijks', '55 9 * * *', $job$
  select net.http_post(
    url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-samenwerkingen',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$job$);
