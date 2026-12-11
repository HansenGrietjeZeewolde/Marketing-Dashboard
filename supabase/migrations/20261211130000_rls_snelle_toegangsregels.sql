-- Toegepast in Supabase als migratie rls_snelle_toegangsregels (versie 20261211091117).
-- Tegen de statement timeout bij inloggen: de policies rekenen de zichtbare
-- locaties/campagnes één keer uit (… in (select …)) in plaats van een functie per regel.

create or replace function public.visible_location_ids()
returns setof text language sql stable security definer set search_path to '' as $$
  select l.id::text from public.locations l
  where public.mag_app('marketing')
    and (public.is_admin() or exists (select 1 from public.location_members m where m.user_id = auth.uid() and m.location_id = l.id));
$$;
create or replace function public.visible_campaign_ids()
returns setof text language sql stable security definer set search_path to '' as $$
  select k.id from public.ad_campaigns k
  where k.location_id in (select public.visible_location_ids())
     or (k.location_id is null and public.is_admin());
$$;
grant execute on function public.visible_location_ids() to authenticated;
grant execute on function public.visible_campaign_ids() to authenticated;
drop policy if exists "posts per locatie" on public.posts;
create policy "posts per locatie" on public.posts for select to authenticated
  using (location_id in (select public.visible_location_ids()));
drop policy if exists "postcijfers per locatie" on public.post_metrics;
create policy "postcijfers per locatie" on public.post_metrics for select to authenticated
  using (post_id in (select p.id from public.posts p where p.location_id in (select public.visible_location_ids())));
drop policy if exists "advertentiecijfers per locatie" on public.ad_insights_daily;
create policy "advertentiecijfers per locatie" on public.ad_insights_daily for select to authenticated
  using (campaign_id in (select public.visible_campaign_ids()));
drop policy if exists "advertenties per locatie" on public.ad_ads;
create policy "advertenties per locatie" on public.ad_ads for select to authenticated
  using (campaign_id in (select public.visible_campaign_ids()));
