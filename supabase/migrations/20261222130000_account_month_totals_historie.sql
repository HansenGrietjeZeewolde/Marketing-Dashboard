-- PAS UITVOEREN NADAT de nieuwe meta-sync live staat: de oude versie kent de taaksoort
-- 'maand' niet en zou dan opnieuw dagcijfers ophalen.
-- Zet de historie van de maandcijfers in de wachtrij: per account januari 2025 tot en met
-- de vorige maand. De lopende en de vorige maand ververst meta-sync elke nacht zelf.
insert into public.backfill_jobs (account_id, period_start, period_end, kind)
select a.id, m::date, (m + interval '1 month')::date, 'maand'
from public.social_accounts a
cross join generate_series(date '2025-01-01', date_trunc('month', current_date) - interval '1 month', interval '1 month') m
where a.connected
on conflict (account_id, period_start, kind) do nothing;

-- Twee taken per minuut, alleen zolang er taken klaarstaan.
select cron.schedule('meta-backfill', '* * * * *', $job$
  select net.http_post(
    url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
    body := '{"mode":"backfill-step","n":2}'::jsonb, timeout_milliseconds := 150000)
  where exists (select 1 from public.backfill_jobs
    where status in ('pending', 'running') and attempts < 6 and not_before <= now());
$job$);
