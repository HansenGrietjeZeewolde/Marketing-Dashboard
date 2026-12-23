-- Uitgevoerd op 23 december 2026, samen met versie 2 van de functie. Facebook-verhalen in de ruwe laag, naast de reacties per dag.
-- Hoort bij versie 2 van de functie meta-ophaal-orkest. Eerst deze migratie, dan de functie.
-- Alleen nieuwe onderdelen, plus een extra toegestane waarde in ruw.taken.
-- Terugdraaien: supabase/handmatig/2026-12-ophaal-orkest/4_verhalen_opslaan.sql, onderaan.

-- Eén regel per verhaal per ronde, nooit overschreven. Leeg = niet door Meta geleverd, nooit 0.
create table ruw.fb_verhalen (
  account_id uuid not null references public.social_accounts(id),
  meta_id text not null,
  ronde text not null,
  location_id text not null,
  bron text not null,                -- lijst bij Meta: stories
  opgehaald_op timestamptz not null default now(),
  gepost_op timestamptz not null,
  reacties int,                      -- pages_fb_story_thread_lightweight_reactions
  gedeeld int,                       -- pages_fb_story_shares
  melding text,                      -- foutcode van Meta als een cijfer daardoor ontbreekt
  primary key (account_id, meta_id, ronde)
);
alter table ruw.fb_verhalen enable row level security;
revoke all on ruw.fb_verhalen from public, anon, authenticated, service_role;

alter table ruw.taken drop constraint taken_wat_check;
alter table ruw.taken add constraint taken_wat_check check (wat in ('posts', 'reacties', 'verhalen'));

create function public.ruw_verhalen_bekend(p_account uuid, p_ronde text, p_ids text[])
returns setof text language sql stable security definer set search_path = '' as $$
  select meta_id from ruw.fb_verhalen where account_id = p_account and ronde = p_ronde and meta_id = any (p_ids)
$$;

create function public.ruw_verhalen_opslaan(p_account uuid, p_ronde text, p_bron text, p_rijen jsonb)
returns int language sql security definer set search_path = '' as $$
  with nieuw as (
    insert into ruw.fb_verhalen (account_id, meta_id, ronde, location_id, bron, gepost_op, reacties, gedeeld, melding)
    select a.id, r.meta_id, p_ronde, a.location_id, p_bron, r.gepost_op, r.reacties, r.gedeeld, r.melding
    from public.social_accounts a cross join jsonb_to_recordset(p_rijen)
      as r(meta_id text, gepost_op timestamptz, reacties int, gedeeld int, melding text)
    where a.id = p_account and a.platform = 'facebook'
    on conflict do nothing returning 1)
  select count(*)::int from nieuw
$$;

revoke all on function public.ruw_verhalen_bekend(uuid, text, text[]), public.ruw_verhalen_opslaan(uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.ruw_verhalen_bekend(uuid, text, text[]), public.ruw_verhalen_opslaan(uuid, text, text, jsonb)
  to service_role;
