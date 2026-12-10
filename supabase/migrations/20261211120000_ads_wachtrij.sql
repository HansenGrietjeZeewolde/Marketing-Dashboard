-- Advertentiecijfers via een wachtrij, net als de organische historie.
-- Eén taak = één advertentieaccount en één periode (een maand voor de historie,
-- de laatste 35 dagen voor de nachtelijke ronde). Elke minuut pakt meta-ads-sync
-- per account hooguit één taak op. Een taak onthoudt waar hij was (after_cursor
-- van Meta), dus na een limiet of time-out gaat hij verder waar hij stopte.

alter table public.ad_accounts add column if not exists has_campaigns boolean;   -- false = overslaan (geen campagnes)
alter table public.ad_accounts add column if not exists synced_until  date;      -- alles tot en met deze dag is binnen
alter table public.ad_accounts add column if not exists wait_until    timestamptz; -- Meta-limiet: niet eerder opnieuw

alter table public.ad_insights_daily add column if not exists action_values    jsonb;
alter table public.ad_insights_daily add column if not exists conversion_value numeric(12, 2) not null default 0;

create table if not exists public.ad_sync_jobs (
  id            bigint generated always as identity primary key,
  account_id    text not null references public.ad_accounts(id) on delete cascade,
  kind          text not null check (kind in ('opbouw', 'cijfers')),
  period_start  date,              -- alleen bij cijfers; tot en met period_end
  period_end    date,
  after_cursor  text,              -- volgende pagina bij Meta (hervatten)
  rows          int not null default 0,
  status        text not null default 'pending' check (status in ('pending', 'running', 'done', 'error')),
  attempts      int not null default 0,
  not_before    timestamptz not null default now(),
  last_error    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists ad_sync_jobs_open_idx on public.ad_sync_jobs (account_id, status);
alter table public.ad_sync_jobs enable row level security;
create policy "beheer ziet de advertentiewachtrij" on public.ad_sync_jobs for select to authenticated using ((select public.is_admin()));

-- Taken klaarzetten. Historie: elke maand vanaf januari 2025 die nog geen taak had
-- (en nog niet helemaal binnen is).
-- Recent: de laatste p_days dagen, tenzij daar al een open taak voor is.
create or replace function public.ad_sync_enqueue(p_days int)
returns int language plpgsql security definer set search_path = public as $$
declare a record; n int := 0; c int; recent_start date := current_date - p_days;
begin
  for a in select * from public.ad_accounts where connected loop
    -- accounts zonder campagnes alleen op zondag even controleren
    continue when a.has_campaigns is false and extract(dow from current_date) <> 0;
    if not exists (select 1 from public.ad_sync_jobs where account_id = a.id and kind = 'opbouw' and status in ('pending', 'running')) then
      insert into public.ad_sync_jobs (account_id, kind) values (a.id, 'opbouw'); n := n + 1;
    end if;
    continue when a.has_campaigns is false;
    insert into public.ad_sync_jobs (account_id, kind, period_start, period_end)
    select a.id, 'cijfers', m::date, least((m + interval '1 month - 1 day')::date, current_date)
    from generate_series(date '2025-01-01', date_trunc('month', recent_start), interval '1 month') m
    where not exists (select 1 from public.ad_sync_jobs j where j.account_id = a.id and j.kind = 'cijfers'
                        and (j.period_start between m::date and (m + interval '1 month - 1 day')::date
                             or (j.status = 'done' and j.period_start <= m::date and j.period_end >= (m + interval '1 month - 1 day')::date)));
    get diagnostics c = row_count; n := n + c;
    if not exists (select 1 from public.ad_sync_jobs where account_id = a.id and kind = 'cijfers'
                     and status in ('pending', 'running') and period_end >= current_date - 1) then
      insert into public.ad_sync_jobs (account_id, kind, period_start, period_end)
      values (a.id, 'cijfers', greatest(recent_start, date '2025-01-01'), current_date); n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- Per account hooguit één taak tegelijk; eerst de opbouw (campagnes en
-- advertenties), dan de recente dagen, dan de historie van oud naar nieuw.
-- Taken die langer dan 5 minuten 'running' staan, gaan terug naar 'pending'.
create or replace function public.ad_sync_claim(n int)
returns setof public.ad_sync_jobs language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('ad_sync_claim'));
  update public.ad_sync_jobs set status = 'pending', updated_at = now()
   where status = 'running' and updated_at < now() - interval '5 minutes';
  return query
  with cand as (
    select distinct on (j.account_id) j.id
    from public.ad_sync_jobs j join public.ad_accounts a on a.id = j.account_id
    where j.status = 'pending' and j.not_before <= now() and j.attempts < 6
      and a.connected and (a.wait_until is null or a.wait_until <= now())
      and not exists (select 1 from public.ad_sync_jobs r where r.account_id = j.account_id and r.status = 'running')
      and (j.kind = 'opbouw' or not exists (select 1 from public.ad_sync_jobs o where o.account_id = j.account_id
                                              and o.kind = 'opbouw' and o.status in ('pending', 'running')))
    order by j.account_id, (j.kind = 'opbouw') desc, (j.period_end >= current_date - 1) desc, j.period_start, j.id
  )
  update public.ad_sync_jobs b set status = 'running', attempts = attempts + 1, updated_at = now()
   where b.id in (select id from cand limit n)
  returning b.*;
end $$;

-- Tot welke dag is een account binnen? De dag vóór de oudste open taak, of
-- anders het einde van de laatste afgeronde taak.
create or replace function public.ad_sync_progress(p_account text)
returns void language sql security definer set search_path = public as $$
  update public.ad_accounts a set
    synced_until = (select case when o.d is not null then nullif(greatest(o.d, date '2024-12-31'), date '2024-12-31') else dn.d end
                    from (select min(period_start) - 1 as d from public.ad_sync_jobs
                           where account_id = p_account and kind = 'cijfers' and status in ('pending', 'running')) o,
                         (select max(period_end) as d from public.ad_sync_jobs
                           where account_id = p_account and kind = 'cijfers' and status = 'done') dn),
    last_synced_at = now()
  where a.id = p_account;
$$;

-- Ronde afsluiten zodra de wachtrij leeg is: per account het aantal regels en fouten.
create or replace function public.ad_sync_close_runs()
returns void language plpgsql security definer set search_path = public as $$
declare r record; det jsonb; bad int; total int;
begin
  if exists (select 1 from public.ad_sync_jobs where status in ('pending', 'running') and attempts < 6) then return; end if;
  for r in select * from public.sync_runs where status = 'running' and triggered_by like '%advertenties' loop
    select coalesce(jsonb_agg(x order by x->>'name'), '[]'::jsonb),
           count(*) filter (where x ? 'error'), count(*)
      into det, bad, total
    from (
      select jsonb_strip_nulls(jsonb_build_object(
        'kind', 'advertenties', 'account', a.id, 'name', a.name,
        'rows', coalesce(sum(j.rows) filter (where j.kind = 'cijfers'), 0),
        'jobs', count(j.id),
        'synced_until', a.synced_until,
        'error', (array_agg(j.last_error) filter (where j.status = 'error'))[1])) as x
      from public.ad_accounts a
      left join public.ad_sync_jobs j on j.account_id = a.id and j.updated_at >= r.started_at
      where a.connected and a.has_campaigns is not false
      group by a.id, a.name, a.synced_until
    ) s;
    update public.sync_runs set status = case when bad = 0 then 'ok' when bad < total then 'partial' else 'error' end,
      details = det, finished_at = now() where id = r.id;
  end loop;
end $$;

revoke all on function public.ad_sync_enqueue(int), public.ad_sync_claim(int), public.ad_sync_progress(text), public.ad_sync_close_runs()
  from public, anon, authenticated;
grant execute on function public.ad_sync_enqueue(int), public.ad_sync_claim(int), public.ad_sync_progress(text), public.ad_sync_close_runs()
  to service_role;

-- Conversies en de waarde ervan ook per campagne per dag.
drop view if exists public.ad_campaign_daily;
create view public.ad_campaign_daily with (security_invoker = true) as
select campaign_id, account_id, day,
       sum(spend)::numeric(12, 2) as spend, sum(impressions)::int as impressions, sum(reach)::int as reach,
       sum(link_clicks)::int as link_clicks, sum(interactions)::int as interactions, sum(conversions)::int as conversions,
       sum(conversion_value)::numeric(12, 2) as conversion_value
from public.ad_insights_daily
group by campaign_id, account_id, day;
grant select on public.ad_campaign_daily to authenticated;

-- Elke minuut een stap, alleen zolang er taken klaarstaan.
select cron.schedule('meta-ads-wachtrij', '* * * * *', $job$
  select net.http_post(
    url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-ads-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
    body := '{"mode":"stap"}'::jsonb, timeout_milliseconds := 150000)
  where exists (select 1 from public.ad_sync_jobs where status = 'pending' and attempts < 6 and not_before <= now());
$job$);
