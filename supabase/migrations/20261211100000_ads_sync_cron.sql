-- Nachtelijke advertentieronde, een kwartier ná de organische ronde (02:30 UTC).
-- Zonder koppeling met advertentierechten slaat meta-ads-sync zichzelf over.
select cron.schedule('meta-ads-sync-nachtelijk', '45 2 * * *', $job$
  select net.http_post(
    url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-ads-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
    body := '{"days":35}'::jsonb, timeout_milliseconds := 150000);
$job$);
