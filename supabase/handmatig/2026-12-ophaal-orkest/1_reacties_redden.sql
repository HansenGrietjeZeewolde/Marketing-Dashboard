-- Proef (stap 1) gedaan op 23 december 2026; opslaan (stap 2) NOG NIET UITGEVOERD. Fase 1: reacties per dag, januari t/m augustus 2025, vier Facebook-pagina's.
-- 8 verzoeken aan Meta per pagina. Buiten 10:00-13:30 Nederlandse tijd. Eén pagina tegelijk.
-- Vooraf: migratie 20261223120000 en functie meta-ophaal-orkest (verify_jwt uit, zoals de andere functies).

-- Stap 1. Proef: alleen tellen.
select ruw.start('hg', 'facebook', 'reacties', '2025-01-01', '2025-09-01', 'redden-2025', true);
-- Antwoord lezen (vervang NUMMER):
-- select status_code, timed_out, content from net._http_response where id = NUMMER;

-- Stap 2. Opslaan, daarna hetzelfde voor kbb, hbvp en bb.
select ruw.start('hg', 'facebook', 'reacties', '2025-01-01', '2025-09-01', 'redden-2025', false);
