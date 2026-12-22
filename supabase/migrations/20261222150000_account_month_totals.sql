-- Cijfers per account per kalendermaand die je niet uit dagen kunt optellen.
--   reach  uniek bereik over de hele maand, rechtstreeks van Meta. Leeg of geen rij = niet geleverd.
-- Alleen een nieuwe tabel: account_daily, account_monthly en de rest blijven ongewijzigd.
create table public.account_month_totals (
  account_id uuid not null references public.social_accounts(id) on delete cascade,
  location_id text not null,
  platform text not null check (platform in ('facebook', 'instagram')),
  month date not null check (month = date_trunc('month', month)::date),
  reach bigint check (reach >= 0),
  reach_until date,                  -- laatste dag die in reach meetelt (lopende maand: gisteren)
  updated_at timestamptz not null default now(),
  primary key (account_id, month)
);
alter table public.account_month_totals enable row level security;
create policy "maandcijfers per locatie" on public.account_month_totals for select to authenticated
  using (location_id in (select public.visible_location_ids()));
revoke all on public.account_month_totals from anon, authenticated;
grant select on public.account_month_totals to authenticated;
grant all on public.account_month_totals to service_role;
