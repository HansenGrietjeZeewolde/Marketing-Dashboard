-- Stap 1. Kopie in een afgeschermd schema (niet bereikbaar via de API).
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table backup.account_daily_20261222 as table public.account_daily;
create table backup.backfill_jobs_20261222 as table public.backfill_jobs;
revoke all on all tables in schema backup from public, anon, authenticated;
-- Controle: beide verschillen moeten 0 zijn.
select (select count(*) from public.account_daily) - (select count(*) from backup.account_daily_20261222) as verschil_dagcijfers,
       (select count(*) from public.backfill_jobs) - (select count(*) from backup.backfill_jobs_20261222) as verschil_wachtrij;
