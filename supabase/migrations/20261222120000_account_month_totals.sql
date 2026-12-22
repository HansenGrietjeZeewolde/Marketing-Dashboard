-- Maandcijfers die niet uit dagcijfers op te tellen zijn, per account per kalendermaand:
--   reach                    uniek bereik over de hele maand, rechtstreeks van Meta
--   interactions_calculated  Facebook-interacties, zelf berekend uit reacties, opmerkingen,
--                            gedeeld en verhalen (Meta levert het cijfer uit Business Suite niet)
-- Leeg = niet door Meta geleverd. account_daily en account_monthly blijven ongewijzigd,
-- zodat de vorige versie van het dashboard blijft werken.
create table if not exists public.account_month_totals (
  account_id uuid not null references public.social_accounts(id) on delete cascade,
  location_id text not null,
  platform text not null check (platform in ('facebook', 'instagram')),
  month date not null check (month = date_trunc('month', month)::date),
  reach bigint,
  interactions_calculated bigint,
  interactions_parts jsonb,          -- opbouw van interactions_calculated, ter controle
  updated_at timestamptz not null default now(),
  primary key (account_id, month)
);
alter table public.account_month_totals enable row level security;
drop policy if exists "maandcijfers per locatie" on public.account_month_totals;
create policy "maandcijfers per locatie" on public.account_month_totals for select to authenticated
  using (location_id in (select public.visible_location_ids()));
revoke all on public.account_month_totals from anon, authenticated;
grant select on public.account_month_totals to authenticated;
grant all on public.account_month_totals to service_role;

-- Wachtrij geschikt maken voor een tweede soort taak ('maand' naast 'dagen') en voor
-- wachten als Meta de verzoeklimiet meldt.
alter table public.backfill_jobs
  add column if not exists kind text not null default 'dagen' check (kind in ('dagen', 'maand')),
  add column if not exists not_before timestamptz not null default now();
alter table public.backfill_jobs drop constraint if exists backfill_jobs_account_id_period_start_key;
alter table public.backfill_jobs drop constraint if exists backfill_jobs_account_period_kind_key;
alter table public.backfill_jobs add constraint backfill_jobs_account_period_kind_key unique (account_id, period_start, kind);

-- Zelfde werking als voorheen; alleen 'dagen'-taken worden gesplitst (een maandcijfer kan niet in delen).
create or replace function public.backfill_claim(n int)
returns setof public.backfill_jobs
language plpgsql security definer set search_path = public as $$
declare j record; mid date;
begin
  for j in
    select * from public.backfill_jobs
    where kind = 'dagen'
      and ((status = 'running' and updated_at < now() - interval '5 minutes')
        or (status = 'error' and (last_error ilike '%546%' or last_error ilike '%compute%' or last_error ilike '%worker%' or last_error ilike '%status 5%')))
      and period_end - period_start >= 8
    for update skip locked
  loop
    mid := j.period_start + ((j.period_end - j.period_start) / 2);
    update public.backfill_jobs set period_end = mid, status = 'pending', attempts = 0, last_error = null, updated_at = now() where id = j.id;
    insert into public.backfill_jobs (account_id, period_start, period_end) values (j.account_id, mid, j.period_end)
      on conflict (account_id, period_start, kind) do nothing;
  end loop;

  return query
  update public.backfill_jobs b set status = 'running', attempts = attempts + 1, updated_at = now()
  where b.id in (
    select id from public.backfill_jobs
    where attempts < 6 and not_before <= now()
      and ((status = 'pending') or (status = 'running' and updated_at < now() - interval '5 minutes'))
    order by period_start desc, id
    limit n
    for update skip locked)
  returning b.*;
end $$;
revoke all on function public.backfill_claim(int) from public, anon, authenticated;
grant execute on function public.backfill_claim(int) to service_role;
