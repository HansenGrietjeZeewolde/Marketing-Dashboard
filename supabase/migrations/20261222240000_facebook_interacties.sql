-- Uitgevoerd op 22 december 2026. Facebook-interacties per maand, zelf berekend (functie
-- meta-facebook-interacties). Een benadering, lager dan in Business Suite; daarom in een eigen
-- kolom. account_daily en de andere kolommen blijven ongewijzigd.
alter table public.account_month_totals add column interactions_calc bigint check (interactions_calc >= 0);

-- Opmerkingen en opslagacties uit Facebook-advertenties van een locatie in een periode.
create function public.fb_ad_comments_saves(p_location text, p_from date, p_to date) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum((a->>'value')::numeric), 0)::bigint
  from public.ad_insights_daily i join public.ad_campaigns c on c.id = i.campaign_id
  cross join lateral jsonb_array_elements(case when jsonb_typeof(i.actions) = 'array' then i.actions else '[]'::jsonb end) a
  where i.platform = 'facebook' and c.location_id = p_location and i.day between p_from and p_to
    and a->>'action_type' in ('comment', 'onsite_conversion.post_save')
$$;
revoke all on function public.fb_ad_comments_saves(text, date, date) from public, anon, authenticated;
grant execute on function public.fb_ad_comments_saves(text, date, date) to service_role;
