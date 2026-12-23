-- Uitgevoerd op 23 december 2026; Hans & Grietje maart, april en mei nog niet geteld. Elk verzoek kost ongeveer 0,5% van de uurlimiet. Geeft Meta de Facebook-verhalen van januari t/m augustus 2025 nog, met reacties?
-- De telfunctie is daarna uit de repo gehaald; zie commit 20c3ee1 als hij ooit weer nodig is.
-- Alleen tellen, niets opslaan. Vooraf: functie tijdelijk-tel-verhalen plaatsen (verify_jwt uit).
-- Eén maand tegelijk, buiten 10:00-13:30. Begin met LOCATIE hg en MAAND 2025-01.
select net.http_post(
  url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/tijdelijk-tel-verhalen',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
  body := jsonb_build_object('locatie', 'LOCATIE', 'maand', 'MAAND'), timeout_milliseconds := 150000) as nummer;
-- Lezen: select status_code, content from net._http_response where id = NUMMER;
-- Terugdraaien: de functie tijdelijk-tel-verhalen verwijderen. Verder verandert er niets.
