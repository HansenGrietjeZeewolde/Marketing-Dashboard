-- Advertentiecijfers per campagne per dag (alle advertenties en platforms samen),
-- zodat het dashboard niet elke advertentie per platform hoeft te laden.
-- security_invoker: de rechten van ad_insights_daily (per locatie) blijven gelden.
create or replace view public.ad_campaign_daily with (security_invoker = true) as
select campaign_id, account_id, day,
       sum(spend)::numeric(12, 2) as spend, sum(impressions)::int as impressions, sum(reach)::int as reach,
       sum(link_clicks)::int as link_clicks, sum(interactions)::int as interactions, sum(conversions)::int as conversions
from public.ad_insights_daily
group by campaign_id, account_id, day;
grant select on public.ad_campaign_daily to authenticated;
