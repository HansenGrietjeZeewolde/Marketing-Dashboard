-- Uitgevoerd op 23 december 2026, samen met de functie (versie 1). Ruwe laag voor het ophaalorkest (functie meta-ophaal-orkest).
-- Alleen nieuwe onderdelen: bestaande tabellen, functies en geplande taken blijven ongewijzigd.
-- Het schema ruw staat niet in de API en niemand behalve de eigenaar mag erin. De Edge Function
-- komt er alleen via de functies public.ruw_* onderaan, die alleen de service role mag aanroepen.
-- Terugdraaien: supabase/handmatig/2026-12-ophaal-orkest/9_terugdraaien.sql

create schema ruw;
revoke all on schema ruw from public;

-- Eén regel per post per ronde. Een ronde is een vaste opname: een bestaande regel wordt nooit
-- overschreven. Opnieuw meten = een nieuwe ronde. Leeg = niet door Meta geleverd, nooit 0.
create table ruw.posts (
  account_id uuid not null references public.social_accounts(id),
  meta_id text not null,
  ronde text not null,
  location_id text not null,
  platform text not null check (platform in ('facebook', 'instagram')),
  bron text not null,                -- lijst bij Meta: feed of media
  opgehaald_op timestamptz not null default now(),
  gepost_op timestamptz not null,
  soort text not null,               -- zelfde indeling als public.posts.media_type
  soort_meta text,                   -- hoe Meta het zelf noemt, om verschillen te verklaren
  tekst text,
  link text,
  likes int, opmerkingen int, gedeeld int, opgeslagen int, bereik int, weergaven int,
  melding text,                      -- waarom een cijfer ontbreekt, als Meta een reden gaf
  primary key (account_id, meta_id, ronde)
);

-- Reacties per dag op een Facebook-pagina (page_actions_post_reactions_total).
create table ruw.fb_reacties_dag (
  account_id uuid not null references public.social_accounts(id),
  dag date not null,                 -- Meta-dag (Californië)
  ronde text not null,
  location_id text not null,
  bron text not null,
  opgehaald_op timestamptz not null default now(),
  eindtijd timestamptz not null,     -- end_time zoals Meta het geeft
  soorten jsonb,                     -- aantal per soort reactie, zoals Meta het geeft
  totaal int,                        -- som van soorten; leeg als Meta geen enkel getal geeft
  primary key (account_id, dag, ronde)
);

-- Voortgang: één taak per account per kalendermaand. Verder gaan = open taken oppakken.
create table ruw.taken (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.social_accounts(id),
  wat text not null check (wat in ('posts', 'reacties')),
  ronde text not null,
  van date not null,                 -- Nederlandse kalenderdag
  tot date not null,                 -- exclusief
  status text not null default 'open' check (status in ('open', 'bezig', 'klaar', 'onvolledig', 'fout')),
  pogingen int not null default 0,
  telling jsonb,
  melding text,
  bijgewerkt_op timestamptz not null default now(),
  check (van < tot),
  unique (account_id, wat, ronde, van, tot)
);

-- Eén regel: tot wanneer we Meta met rust laten.
create table ruw.pauze (
  id boolean primary key default true check (id),
  wacht_tot timestamptz not null default '-infinity',
  reden text
);
insert into ruw.pauze default values;

alter table ruw.posts enable row level security;
alter table ruw.fb_reacties_dag enable row level security;
alter table ruw.taken enable row level security;
alter table ruw.pauze enable row level security;
revoke all on all tables in schema ruw from public, anon, authenticated, service_role;

-- ---------- Toegang voor de Edge Function ----------

-- Deelt een periode op in kalendermaanden, met de grenzen in Nederlandse tijd.
create function public.ruw_stukken(p_van date, p_tot date)
returns table (van date, tot date, van_utc timestamptz, tot_utc timestamptz)
language sql stable set search_path = '' as $$
  select g.v, g.t, g.v::timestamp at time zone 'Europe/Amsterdam', g.t::timestamp at time zone 'Europe/Amsterdam'
  from (select greatest(m::date, p_van) as v, least((m + interval '1 month')::date, p_tot) as t
        from generate_series(date_trunc('month', p_van::timestamp), p_tot::timestamp - interval '1 day', interval '1 month') m) g
  order by g.v
$$;

create function public.ruw_taken_maken(p_account uuid, p_wat text, p_ronde text, p_van date, p_tot date)
returns void language sql security definer set search_path = '' as $$
  insert into ruw.taken (account_id, wat, ronde, van, tot)
  select p_account, p_wat, p_ronde, s.van, s.tot from public.ruw_stukken(p_van, p_tot) s
  on conflict do nothing
$$;

-- Pakt de oudste open taak, of een taak die al 10 minuten hangt. Na 5 pogingen niet meer.
create function public.ruw_taak_pakken(p_account uuid, p_wat text, p_ronde text, p_van date, p_tot date)
returns table (id bigint, van date, tot date, van_utc timestamptz, tot_utc timestamptz)
language sql security definer set search_path = '' as $$
  update ruw.taken t set status = 'bezig', pogingen = t.pogingen + 1, bijgewerkt_op = now()
  where t.id = (
    select k.id from ruw.taken k
    where k.account_id = p_account and k.wat = p_wat and k.ronde = p_ronde and k.van >= p_van and k.tot <= p_tot
      and k.pogingen < 5
      and (k.status = 'open' or (k.status = 'bezig' and k.bijgewerkt_op < now() - interval '10 minutes'))
    order by k.van limit 1 for update skip locked)
  returning t.id, t.van, t.tot, t.van::timestamp at time zone 'Europe/Amsterdam', t.tot::timestamp at time zone 'Europe/Amsterdam'
$$;

-- p_telt_niet: stoppen door een pauze is geen mislukte poging.
create function public.ruw_taak_melden(p_id bigint, p_status text, p_telling jsonb, p_melding text, p_telt_niet boolean)
returns void language sql security definer set search_path = '' as $$
  update ruw.taken set status = p_status, telling = coalesce(p_telling, telling), melding = p_melding,
    pogingen = greatest(pogingen - p_telt_niet::int, 0), bijgewerkt_op = now()
  where id = p_id
$$;

create function public.ruw_stand(p_account uuid, p_wat text, p_ronde text, p_van date, p_tot date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (
    select status, count(*) as n from ruw.taken
    where account_id = p_account and wat = p_wat and ronde = p_ronde and van >= p_van and tot <= p_tot group by status) q
$$;

-- Welke van deze posts staan al in deze ronde?
create function public.ruw_bekend(p_account uuid, p_ronde text, p_ids text[])
returns setof text language sql stable security definer set search_path = '' as $$
  select meta_id from ruw.posts where account_id = p_account and ronde = p_ronde and meta_id = any (p_ids)
$$;

create function public.ruw_posts_opslaan(p_account uuid, p_ronde text, p_bron text, p_rijen jsonb)
returns int language sql security definer set search_path = '' as $$
  with nieuw as (
    insert into ruw.posts (account_id, meta_id, ronde, location_id, platform, bron, gepost_op, soort, soort_meta, tekst, link,
      likes, opmerkingen, gedeeld, opgeslagen, bereik, weergaven, melding)
    select a.id, r.meta_id, p_ronde, a.location_id, a.platform, p_bron, r.gepost_op, r.soort, r.soort_meta, r.tekst, r.link,
      r.likes, r.opmerkingen, r.gedeeld, r.opgeslagen, r.bereik, r.weergaven, r.melding
    from public.social_accounts a cross join jsonb_to_recordset(p_rijen) as r(meta_id text, gepost_op timestamptz, soort text,
      soort_meta text, tekst text, link text, likes int, opmerkingen int, gedeeld int, opgeslagen int, bereik int, weergaven int, melding text)
    where a.id = p_account
    on conflict do nothing returning 1)
  select count(*)::int from nieuw
$$;

create function public.ruw_reacties_opslaan(p_account uuid, p_ronde text, p_bron text, p_rijen jsonb)
returns int language sql security definer set search_path = '' as $$
  with nieuw as (
    insert into ruw.fb_reacties_dag (account_id, dag, ronde, location_id, bron, eindtijd, soorten, totaal)
    select a.id, r.dag, p_ronde, a.location_id, p_bron, r.eindtijd, r.soorten, r.totaal
    from public.social_accounts a cross join jsonb_to_recordset(p_rijen) as r(dag date, eindtijd timestamptz, soorten jsonb, totaal int)
    where a.id = p_account and a.platform = 'facebook'
    on conflict do nothing returning 1)
  select count(*)::int from nieuw
$$;

create function public.ruw_pauze_lezen()
returns table (wacht_tot timestamptz, reden text)
language sql stable security definer set search_path = '' as $$
  select p.wacht_tot, p.reden from ruw.pauze p where p.wacht_tot > now()
$$;

create function public.ruw_pauze_zetten(p_minuten int, p_reden text)
returns void language sql security definer set search_path = '' as $$
  update ruw.pauze set reden = case when now() + make_interval(mins => p_minuten) > wacht_tot then p_reden else reden end,
    wacht_tot = greatest(wacht_tot, now() + make_interval(mins => p_minuten)) where id
$$;

-- Supabase geeft nieuwe functies in public standaard aan iedereen; hier alleen aan de service role.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'ruw\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---------- Starten vanuit de database ----------
-- select ruw.start('hg', 'facebook', 'posts', '2025-01-01', '2026-01-01', 'proef-1', true);
-- Geeft het nummer van het verzoek; het antwoord staat daarna in net._http_response.
-- De sleutel komt uit Vault en komt nergens in beeld. p_proef: alleen tellen, niets opslaan.
create function ruw.start(p_locatie text, p_kanaal text, p_wat text, p_van date, p_tot date, p_ronde text, p_proef boolean)
returns bigint language sql set search_path = '' as $$
  select net.http_post(
    url := 'https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-ophaal-orkest',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_sync_secret')),
    body := jsonb_build_object('locatie', p_locatie, 'kanaal', p_kanaal, 'wat', p_wat, 'van', p_van, 'tot', p_tot,
      'ronde', p_ronde, 'proef', p_proef),
    timeout_milliseconds := 150000)
$$;
revoke all on function ruw.start(text, text, text, date, date, text, boolean) from public;
