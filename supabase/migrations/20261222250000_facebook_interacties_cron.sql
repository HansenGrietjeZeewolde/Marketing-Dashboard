-- UITGEVOERD op 23 december 2026. Eerste ronde: 24 december 11:15 UTC.
-- Elke dag 11:15 UTC, ruim na de andere rondes vanwege de uurlimiet van Meta.
-- Uitzetten: select cron.unschedule('meta-facebook-interacties-dagelijks');
select cron.schedule('meta-facebook-interacties-dagelijks', '15 11 * * *', $job$
  select net.http_post(
    url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-facebook-interacties',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$job$);
