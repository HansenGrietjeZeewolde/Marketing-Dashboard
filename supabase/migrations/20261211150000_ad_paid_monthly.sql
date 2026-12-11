-- Betaalde weergaven en interacties per locatie, platform en kalendermaand, uit de
-- dagcijfers van de advertenties: in de maand waarin ze echt vertoond zijn (niet de
-- maand waarin de post geplaatst is). Alleen Facebook en Instagram; Threads,
-- Messenger en Audience Network tellen niet mee voor de accounts.
-- security_invoker: de toegangsregels van ad_insights_daily en ad_campaigns gelden.
create or replace view public.ad_paid_monthly with (security_invoker = true) as
select c.location_id, i.platform, date_trunc('month', i.day)::date as month,
  sum(i.impressions)::bigint as views,
  sum(i.interactions)::bigint as interactions
from public.ad_insights_daily i
join public.ad_campaigns c on c.id = i.campaign_id
where i.platform in ('facebook', 'instagram') and c.location_id is not null
group by c.location_id, i.platform, date_trunc('month', i.day);

grant select on public.ad_paid_monthly to authenticated;
