-- Haalt de hele ruwe laag weg. Het dashboard en de dagelijkse rondes gebruiken hier niets van.
-- LET OP: na 1 januari 2027 geeft Meta de reacties van begin 2025 niet meer. Daarom eerst een kopie.
-- 1. Edge Function meta-ophaal-orkest verwijderen (Supabase, Edge Functions).
-- 2. Dit script:
begin;
create table backup.ruw_fb_reacties_dag as select * from ruw.fb_reacties_dag;
revoke all on backup.ruw_fb_reacties_dag from public, anon, authenticated;
drop function public.ruw_stukken(date, date), public.ruw_taken_maken(uuid, text, text, date, date),
  public.ruw_taak_pakken(uuid, text, text, date, date), public.ruw_taak_melden(bigint, text, jsonb, text, boolean),
  public.ruw_stand(uuid, text, text, date, date), public.ruw_bekend(uuid, text, text[]),
  public.ruw_posts_opslaan(uuid, text, text, jsonb), public.ruw_reacties_opslaan(uuid, text, text, jsonb),
  public.ruw_pauze_lezen(), public.ruw_pauze_zetten(int, text);
drop schema ruw cascade;
commit;
