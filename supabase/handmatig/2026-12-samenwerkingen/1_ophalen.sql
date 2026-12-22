-- Na migratie 20261222190000 en het plaatsen van meta-samenwerkingen.
-- Stap 1. Een ronde met alles:true kost ongeveer 100 verzoeken. Doe geen twee rondes binnen een uur:
-- dan geeft Meta foutcode #4 (limiet). Wat al is opgehaald, wordt bij een volgende ronde overgeslagen.
-- Eerst met '{"alles":true,"proef":true}' en het antwoord bekijken; een uur later zonder proef.
select net.http_post(
  url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-samenwerkingen',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
  body := '{"alles":true,"proef":true}'::jsonb, timeout_milliseconds := 150000) as verzoek;

-- Stap 2. Controle: 34 eigen, waarvan 7 tussen gekoppelde accounts (die staan al in posts) en 27 van
-- verbouwingdebetovering (eigen account, niet gekoppeld; komt daarom nergens in beeld).
select count(*) as rijen, count(*) filter (where own) as eigen,
  count(*) filter (where own and exists (select 1 from public.posts p where p.platform = 'instagram' and p.external_id = c.external_id)) as eigen_in_posts,
  count(*) filter (where not own and exists (select 1 from public.posts p where p.platform = 'instagram' and p.external_id = c.external_id)) as onterecht_dubbel
from public.collab_posts c;

-- Terugdraaien: select cron.unschedule('meta-samenwerkingen-dagelijks'); drop table public.collab_posts;
