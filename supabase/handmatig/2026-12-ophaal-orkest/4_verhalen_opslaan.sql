-- Uitgevoerd op 23 december 2026 (door de controlechat); controle goed: geteld = opgeslagen. Facebook-verhalen van Hans & Grietje, januari t/m augustus 2025, met reacties.
-- Vooraf: migratie 20261223180000 en versie 2 van meta-ophaal-orkest. Buiten 10:00-13:30.

-- Stap 1. Proef: alleen de verhalen tellen, 8 verzoeken (ongeveer 4% van de uurlimiet).
select ruw.start('hg', 'facebook', 'verhalen', '2025-01-01', '2025-09-01', 'verhalen-2025', true);

-- Stap 2. Opslaan. Kost ongeveer 0,5% per verhaal en pauzeert zelf vanaf 50%.
-- Staat er daarna nog iets open, dan na de pauze dezelfde regel opnieuw. Oudste maand eerst.
select ruw.start('hg', 'facebook', 'verhalen', '2025-01-01', '2025-09-01', 'verhalen-2025', false);

-- Stap 3. Controle, alleen lezen: alle maanden klaar, en geteld = opgeslagen.
select t.van, t.status, t.melding, (t.telling->>'verhalen')::int as geteld, count(v.meta_id) as opgeslagen,
  count(*) filter (where v.meta_id is not null and v.reacties is null) as zonder_reactiegetal,
  count(v.melding) as met_melding
from ruw.taken t
left join ruw.fb_verhalen v on v.account_id = t.account_id and v.ronde = t.ronde
  and v.gepost_op >= t.van::timestamp at time zone 'Europe/Amsterdam' and v.gepost_op < t.tot::timestamp at time zone 'Europe/Amsterdam'
where t.ronde = 'verhalen-2025' and t.wat = 'verhalen'
group by t.id order by t.van;

-- Alleen de verhalen terugdraaien: eerst versie 1 van de functie terugzetten (commit a3f6da8), dan:
-- begin;
-- create table backup.ruw_fb_verhalen as select * from ruw.fb_verhalen;
-- revoke all on backup.ruw_fb_verhalen from public, anon, authenticated;
-- drop function public.ruw_verhalen_bekend(uuid, text, text[]), public.ruw_verhalen_opslaan(uuid, text, text, jsonb);
-- drop table ruw.fb_verhalen;
-- delete from ruw.taken where wat = 'verhalen';
-- alter table ruw.taken drop constraint taken_wat_check;
-- alter table ruw.taken add constraint taken_wat_check check (wat in ('posts', 'reacties'));
-- commit;
