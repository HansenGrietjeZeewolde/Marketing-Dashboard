-- Terugdraaien. Verwijdert alleen wat deze stap heeft toegevoegd. De functie
-- meta-maandbereik verwijder je daarna in Supabase onder Edge Functions.
-- Let op: na 31 december 2026 is januari 2025 niet meer opnieuw op te halen; daarom
-- gaat er eerst een kopie van de tabel naar het schema backup.
select cron.unschedule(jobid) from cron.job where jobname = 'meta-maandbereik-dagelijks';
create table backup.account_month_totals_terug as table public.account_month_totals;
revoke all on backup.account_month_totals_terug from public, anon, authenticated;
drop table public.account_month_totals;
