-- =====================================================================
-- v2: rollen volgens het portaal, advertenties en organisch/betaald.
-- Alleen toevoegingen: de huidige site (main) blijft werken. De rolnaam
-- 'admin' blijft bestaan en geldt als 'beheer'.
-- =====================================================================

-- ---------- rollen en rechten (aansluitend op het portaal) ----------
create table if not exists public.rol_rechten (
  rol  text not null,
  app  text not null,
  mag  boolean not null default true,
  primary key (rol, app)
);
insert into public.rol_rechten (rol, app, mag) values
  ('beheer', 'marketing', true), ('beheer', 'marketing-beheer', true),
  ('admin', 'marketing', true), ('admin', 'marketing-beheer', true),
  ('management', 'marketing', true),
  ('marketing', 'marketing', true)
on conflict (rol, app) do nothing;
alter table public.rol_rechten enable row level security;
create policy "rechten lezen" on public.rol_rechten for select to authenticated using (true);

-- Rollen komen voortaan uit het portaal; niet meer vastzetten op drie namen.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role ~ '^[a-z][a-z_-]*$');

create or replace function public.mag_app(p_app text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select r.mag from public.profiles p join public.rol_rechten r on r.rol = p.role
                   where p.id = auth.uid() and r.app = p_app), false);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.mag_app('marketing-beheer');
$$;

-- Lezen kan alleen wie recht heeft op de app 'marketing', en dan per locatie.
create or replace function public.can_see_location(loc text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.mag_app('marketing') and (public.is_admin()
      or exists (select 1 from public.location_members m
                 where m.user_id = auth.uid() and m.location_id = loc));
$$;

revoke execute on function public.mag_app(text) from public, anon;
grant execute on function public.mag_app(text) to authenticated;

-- Overzicht voor het Beheer-scherm: wie, rol, locaties en of iemand al heeft ingelogd.
create or replace function public.team_overview()
returns table (id uuid, email text, naam text, rol text, locaties text[], uitgenodigd_op timestamptz, laatst_ingelogd timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.email, p.full_name, p.role,
         coalesce(array_agg(m.location_id order by m.location_id) filter (where m.location_id is not null), '{}'),
         u.invited_at, u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.location_members m on m.user_id = p.id
  where public.is_admin()
    and exists (select 1 from public.rol_rechten r where r.rol = p.role and r.app = 'marketing' and r.mag)
  group by p.id, u.invited_at, u.last_sign_in_at
  order by p.full_name nulls last, p.email;
$$;
revoke execute on function public.team_overview() from public, anon;
grant execute on function public.team_overview() to authenticated;

-- ---------- koppeling: de sleutel van wie koppelde, en terug naar de juiste site ----------
create table if not exists private.meta_user_tokens (
  id             int primary key default 1 check (id = 1),     -- één koppeling
  access_token   text not null,
  expires_at     timestamptz,
  scopes         text[],
  meta_user_id   text,
  meta_user_name text,
  connected_by   uuid,
  connected_at   timestamptz not null default now()
);
alter table private.meta_user_tokens enable row level security;
alter table private.oauth_states add column if not exists return_to text;

-- Wat het dashboard over de koppeling mag weten (zonder sleutel).
create table if not exists public.meta_connection (
  id              int primary key default 1 check (id = 1),
  meta_user_name  text,
  connected_by    text,
  connected_at    timestamptz,
  expires_at      timestamptz,
  scopes          text[],
  ad_accounts     int default 0
);
alter table public.meta_connection enable row level security;
create policy "koppeling zien (beheer)" on public.meta_connection for select to authenticated using ((select public.is_admin()));

create or replace function public.meta_save_state2(p_state text, p_user uuid, p_return text)
returns void language sql security definer set search_path = '' as $$
  delete from private.oauth_states where created_at < now() - interval '1 hour';
  insert into private.oauth_states (state, user_id, return_to) values (p_state, p_user, p_return);
$$;
create or replace function public.meta_take_state2(p_state text)
returns table (user_id uuid, return_to text) language sql security definer set search_path = '' as $$
  delete from private.oauth_states
  where state = p_state and created_at > now() - interval '15 minutes'
  returning user_id, return_to;
$$;
create or replace function public.meta_save_user_token(p_token text, p_expires timestamptz, p_scopes text[],
  p_meta_id text, p_meta_name text, p_user uuid)
returns void language sql security definer set search_path = '' as $$
  insert into private.meta_user_tokens (id, access_token, expires_at, scopes, meta_user_id, meta_user_name, connected_by, connected_at)
  values (1, p_token, p_expires, p_scopes, p_meta_id, p_meta_name, p_user, now())
  on conflict (id) do update set access_token = excluded.access_token, expires_at = excluded.expires_at,
    scopes = excluded.scopes, meta_user_id = excluded.meta_user_id, meta_user_name = excluded.meta_user_name,
    connected_by = excluded.connected_by, connected_at = now();
  insert into public.meta_connection (id, meta_user_name, connected_by, connected_at, expires_at, scopes)
  values (1, p_meta_name, (select coalesce(full_name, email) from public.profiles where id = p_user), now(), p_expires, p_scopes)
  on conflict (id) do update set meta_user_name = excluded.meta_user_name, connected_by = excluded.connected_by,
    connected_at = excluded.connected_at, expires_at = excluded.expires_at, scopes = excluded.scopes;
$$;
create or replace function public.meta_user_token()
returns text language sql stable security definer set search_path = '' as $$
  select access_token from private.meta_user_tokens where id = 1;
$$;
revoke execute on function public.meta_save_state2(text, uuid, text), public.meta_take_state2(text),
  public.meta_save_user_token(text, timestamptz, text[], text, text, uuid), public.meta_user_token()
  from public, anon, authenticated;
grant execute on function public.meta_save_state2(text, uuid, text), public.meta_take_state2(text),
  public.meta_save_user_token(text, timestamptz, text[], text, text, uuid), public.meta_user_token()
  to service_role;

-- ---------- advertenties ----------
create table if not exists public.ad_accounts (
  id              text primary key,            -- 'act_123…'
  name            text,
  currency        text,
  timezone        text,
  account_status  int,
  business_name   text,
  has_pixel       boolean,
  connected       boolean not null default true,
  last_synced_at  timestamptz,
  created_at      timestamptz not null default now()
);

-- Locatie van een campagne: volgt uit de naam ("HG – …"); met de hand
-- goed te zetten door location_source = 'handmatig' (dan blijft die staan).
create table if not exists public.ad_campaigns (
  id               text primary key,
  account_id       text not null references public.ad_accounts(id) on delete cascade,
  name             text,
  objective        text,
  status           text,
  location_id      text references public.locations(id),
  location_source  text not null default 'onbekend' check (location_source in ('naam', 'pagina', 'handmatig', 'onbekend')),
  started_at       timestamptz,
  ended_at         timestamptz,
  updated_at       timestamptz not null default now()
);
create index if not exists ad_campaigns_location_idx on public.ad_campaigns (location_id);

alter table public.posts add column if not exists is_ad boolean not null default false;
alter table public.posts add column if not exists thumbnail_path text;
alter table public.posts drop constraint if exists posts_source_check;
alter table public.posts add constraint posts_source_check check (source in ('api', 'import', 'ads'));

create table if not exists public.ad_ads (
  id                  text primary key,
  campaign_id         text not null references public.ad_campaigns(id) on delete cascade,
  account_id          text not null references public.ad_accounts(id) on delete cascade,
  name                text,
  status              text,
  story_id            text,      -- effective_object_story_id van de creative
  instagram_media_id  text,
  post_id             uuid references public.posts(id) on delete set null,
  created_time        timestamptz,
  updated_at          timestamptz not null default now()
);
create index if not exists ad_ads_post_idx on public.ad_ads (post_id);
create index if not exists ad_ads_campaign_idx on public.ad_ads (campaign_id);

create table if not exists public.ad_insights_daily (
  ad_id         text not null references public.ad_ads(id) on delete cascade,
  day           date not null,
  platform      text not null,       -- publisher_platform: facebook, instagram, audience_network, messenger, …
  campaign_id   text not null,
  account_id    text not null,
  spend         numeric(12, 2) not null default 0,
  impressions   int not null default 0,
  reach         int not null default 0,
  link_clicks   int not null default 0,
  interactions  int not null default 0,    -- reacties + opmerkingen + gedeeld + opgeslagen
  conversions   int not null default 0,    -- alleen met een Meta-pixel
  actions               jsonb,
  cost_per_action_type  jsonb,
  primary key (ad_id, day, platform)
);
create index if not exists ad_insights_campaign_day_idx on public.ad_insights_daily (campaign_id, day);

alter table public.ad_accounts       enable row level security;
alter table public.ad_campaigns      enable row level security;
alter table public.ad_ads            enable row level security;
alter table public.ad_insights_daily enable row level security;

create or replace function public.can_see_campaign(c text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ad_campaigns k where k.id = c
    and (public.can_see_location(k.location_id) or (k.location_id is null and public.is_admin())));
$$;
revoke execute on function public.can_see_campaign(text) from public, anon;
grant execute on function public.can_see_campaign(text) to authenticated;

create policy "advertentieaccounts lezen" on public.ad_accounts for select to authenticated using ((select public.mag_app('marketing')));
create policy "campagnes per locatie" on public.ad_campaigns for select to authenticated
  using (public.can_see_location(location_id) or (location_id is null and (select public.is_admin())));
create policy "beheer zet locatie van campagne" on public.ad_campaigns for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "advertenties per locatie" on public.ad_ads for select to authenticated using (public.can_see_campaign(campaign_id));
create policy "advertentiecijfers per locatie" on public.ad_insights_daily for select to authenticated using (public.can_see_campaign(campaign_id));

-- Een met de hand gekozen locatie blijft staan.
create or replace function public.ad_campaign_manual()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.location_id is distinct from old.location_id and current_user = 'authenticated' then
    new.location_source := 'handmatig';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists ad_campaign_manual on public.ad_campaigns;
create trigger ad_campaign_manual before update on public.ad_campaigns
  for each row execute function public.ad_campaign_manual();

-- ---------- posts: advertentie en betaalde weergaven ----------
-- views_paid / interactions_paid: uit de advertenties die deze post promoten
-- (hele looptijd), begrensd op het totaal van de post. Leeg zolang er nog nooit
-- advertenties zijn opgehaald.
create or replace view public.post_stats with (security_invoker = true) as
select
  p.id, p.account_id, p.location_id, p.platform, p.external_id, p.published_at,
  (p.published_at at time zone 'Europe/Amsterdam') as published_local,
  p.media_type, p.caption, p.permalink, p.thumbnail_url, p.source,
  m.captured_on, m.views, m.reach, m.likes, m.comments, m.shares, m.saves,
  m.follows, m.profile_visits, m.clicks, m.watch_time_avg_sec, m.watch_time_total_sec,
  coalesce(m.total_interactions,
           coalesce(m.likes, 0) + coalesce(m.comments, 0) + coalesce(m.shares, 0) + coalesce(m.saves, 0)) as interactions,
  d7.views as views_d7,
  d7.reach as reach_d7,
  coalesce(d7.total_interactions, d7.likes + d7.comments + coalesce(d7.shares, 0) + coalesce(d7.saves, 0)) as interactions_d7,
  (p.is_ad or a.n > 0) as is_ad,
  case when s.synced then least(coalesce(a.impressions, 0), coalesce(m.views, a.impressions, 0)) end as views_paid,
  case when s.synced then least(coalesce(a.interactions, 0),
    coalesce(m.total_interactions, coalesce(m.likes, 0) + coalesce(m.comments, 0) + coalesce(m.shares, 0) + coalesce(m.saves, 0))) end as interactions_paid,
  p.thumbnail_path
from public.posts p
left join lateral (
  select * from public.post_metrics pm where pm.post_id = p.id order by pm.captured_on desc limit 1
) m on true
left join lateral (
  select * from public.post_metrics pm
  where pm.post_id = p.id
    and pm.captured_on >= (p.published_at at time zone 'Europe/Amsterdam')::date + 7
    and pm.captured_on <= (p.published_at at time zone 'Europe/Amsterdam')::date + 10
  order by pm.captured_on limit 1
) d7 on true
left join lateral (
  select count(distinct d.id) as n, sum(i.impressions) as impressions, sum(i.interactions) as interactions
  from public.ad_ads d left join public.ad_insights_daily i on i.ad_id = d.id
  where d.post_id = p.id
) a on true
cross join (select exists (select 1 from public.ad_accounts where last_synced_at is not null) as synced) s;
grant select on public.post_stats to authenticated;
