-- Uitgevoerd op 23 december 2026 voor bb 2018: alle lijsten geven dezelfde posts. Welke lijst van Meta geeft posts van voor 2025 compleet? Alleen tellen, niets opslaan.
-- De telfunctie is daarna uit de repo gehaald; zie commit 20c3ee1 als hij ooit weer nodig is.
-- Vooraf: functie tijdelijk-tel-posts plaatsen (verify_jwt uit; de functie controleert zelf het geheim).
-- Buiten 10:00-13:30. Minstens 38 leesverzoeken per pagina per jaar. Pas locatie en jaar aan.
select net.http_post(
  url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/tijdelijk-tel-posts',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
  body := jsonb_build_object('locatie', 'bb', 'jaar', 2018),
  timeout_milliseconds := 150000) as nummer;

-- Na een minuut, met het nummer van hierboven:
-- select content from net._http_response where id = 0;
