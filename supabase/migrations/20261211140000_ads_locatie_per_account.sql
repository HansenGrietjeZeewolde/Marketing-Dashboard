-- Locatie van een campagne komt voortaan uit het advertentieaccount, niet uit de
-- campagnenaam. De naam (en de pagina van de gepromote post) blijft alleen de
-- terugval voor een account zonder locatie. Een met de hand gekozen locatie blijft staan.
-- Daarnaast: aantal aankopen per dag, om te kunnen zien of de pixel bij aankopen
-- een bedrag meestuurt (opbrengst pas tonen als die past bij het aantal aankopen).

alter table public.ad_accounts add column if not exists location_id text references public.locations(id);

update public.ad_accounts a set location_id = v.loc
from (values ('act_1257504836065914', 'hg'),   -- Hans & Grietje ad
             ('act_575985804549850', 'kbb'),   -- Het Grote Kabouterbos ad
             ('act_817421747320810', 'hbvp'),  -- Heksenblotevoetenpad ad
             ('act_1500155561291834', 'bb'))   -- De Betovering ad
  as v(id, loc)
where a.id = v.id;

alter table public.ad_campaigns drop constraint if exists ad_campaigns_location_source_check;
alter table public.ad_campaigns add constraint ad_campaigns_location_source_check
  check (location_source = any (array['account', 'naam', 'pagina', 'handmatig', 'onbekend']));

-- Eén trigger voor de locatie: handmatig (beheer) gaat voor, dan het account,
-- anders wat de sync uit naam of pagina haalde.
create or replace function public.ad_campaign_manual()
returns trigger language plpgsql set search_path = '' as $$
declare acc_loc text;
begin
  if tg_op = 'UPDATE' and new.location_id is distinct from old.location_id and current_user = 'authenticated' then
    new.location_source := 'handmatig';
  elsif new.location_source is distinct from 'handmatig' then
    select a.location_id into acc_loc from public.ad_accounts a where a.id = new.account_id;
    if acc_loc is not null then
      new.location_id := acc_loc;
      new.location_source := 'account';
    elsif new.location_source = 'account' then
      new.location_id := null;
      new.location_source := 'onbekend';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists ad_campaign_manual on public.ad_campaigns;
create trigger ad_campaign_manual before insert or update on public.ad_campaigns
  for each row execute function public.ad_campaign_manual();

-- Andere locatie op een account: de campagnes volgen (de trigger hierboven doet het werk).
create or replace function public.ad_account_location_changed()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.ad_campaigns set updated_at = now()
  where account_id = new.id and location_source is distinct from 'handmatig';
  return null;
end;
$$;
drop trigger if exists ad_account_location_changed on public.ad_accounts;
create trigger ad_account_location_changed after update of location_id on public.ad_accounts
  for each row when (new.location_id is distinct from old.location_id)
  execute function public.ad_account_location_changed();

-- Bestaande campagnes (de update hierboven vuurde al; dit vangt de rest).
update public.ad_campaigns c set updated_at = now()
from public.ad_accounts a
where a.id = c.account_id and a.location_id is not null and c.location_source is distinct from 'handmatig';

-- Aankopen per regel (Meta meldt dezelfde aankoop onder meerdere namen: het hoogste getal).
create or replace function public.ad_purchases(p_actions jsonb)
returns integer language sql immutable set search_path = '' as $$
  select coalesce(max((e->>'value')::numeric), 0)::integer
  from jsonb_array_elements(case when jsonb_typeof(p_actions) = 'array' then p_actions else '[]'::jsonb end) e
  where e->>'action_type' in ('omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase', 'onsite_web_purchase');
$$;
alter table public.ad_insights_daily add column if not exists purchases integer
  generated always as (public.ad_purchases(actions)) stored;

create or replace view public.ad_campaign_daily with (security_invoker = true) as
select campaign_id, account_id, day,
  sum(spend)::numeric(12,2) as spend,
  sum(impressions)::integer as impressions,
  sum(reach)::integer as reach,
  sum(link_clicks)::integer as link_clicks,
  sum(interactions)::integer as interactions,
  sum(conversions)::integer as conversions,
  sum(conversion_value)::numeric(12,2) as conversion_value,
  sum(purchases)::integer as purchases
from public.ad_insights_daily
group by campaign_id, account_id, day;
