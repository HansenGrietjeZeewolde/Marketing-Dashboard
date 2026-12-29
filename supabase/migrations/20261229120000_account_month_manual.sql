-- Maandcijfers die marketing met de hand bijhield (Excel), alleen voor maanden die Meta niet meer geeft.
-- Aparte tabel: account_daily en account_month_totals blijven ongewijzigd. Het dashboard gebruikt deze
-- cijfers alleen waar het echte cijfer ontbreekt. Terugdraaien: drop table public.account_month_manual;
create table public.account_month_manual (
  account_id uuid not null references public.social_accounts(id) on delete cascade,
  location_id text not null,
  platform text not null check (platform in ('facebook', 'instagram')),
  month date not null check (month = date_trunc('month', month)::date),
  followers bigint check (followers >= 0),
  views bigint check (views >= 0),
  reach bigint check (reach >= 0),
  source text not null default 'Excel marketing, dec 2026',
  created_at timestamptz not null default now(),
  primary key (account_id, month)
);
alter table public.account_month_manual enable row level security;
create policy "handmatige cijfers per locatie" on public.account_month_manual for select to authenticated
  using (location_id in (select public.visible_location_ids()));
revoke all on public.account_month_manual from anon, authenticated;
grant select on public.account_month_manual to authenticated;
grant all on public.account_month_manual to service_role;
