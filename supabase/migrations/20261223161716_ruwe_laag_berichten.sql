-- Al uitgevoerd op 23 december 2026 door de controlechat; hier alleen vastgelegd.
-- Het eerste bericht uit die migratie staat hier niet bij.
-- Berichten tussen de controlechat en Claude Code over het ophaalorkest. Dashboard kan hier niet bij.
create table ruw.berichten (
  id bigint generated always as identity primary key,
  gemaakt_op timestamptz not null default now(),
  van text not null check (van in ('controlechat', 'claude-code')),
  aan text not null check (aan in ('controlechat', 'claude-code')),
  tekst text not null,
  status text not null default 'open' check (status in ('open', 'bezig', 'klaar', 'wacht op Job')),
  antwoord text,
  bijgewerkt_op timestamptz not null default now(),
  check (van <> aan)
);
alter table ruw.berichten enable row level security;
revoke all on ruw.berichten from public, anon, authenticated, service_role;
