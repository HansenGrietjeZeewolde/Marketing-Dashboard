-- Uitgevoerd op 22 december 2026, na migratie 20261222220000. Eenmalig alle Facebook-posts vanaf januari 2025; daarna houdt
-- meta-sync de posts van de laatste 35 dagen (zondag 90) bij.
-- Stap 1. 4 pagina's x 8 kwartalen = 32 leesverzoeken. Noteer het laagste en hoogste nummer.
select min(id) as van, max(id) as tot, count(*) as aantal from (
  select net.http_get(
    url := 'https://graph.facebook.com/v25.0/' || a.external_id || '/posts?limit=100&since=' || k::date || '&until=' || (k + interval '3 months')::date
      || '&fields=id,insights.metric(post_activity_by_action_type)',
    headers := jsonb_build_object('Authorization', 'Bearer ' || t.access_token), timeout_milliseconds := 60000) as id
  from public.social_accounts a join private.meta_tokens t on t.account_id = a.id
  cross join generate_series(timestamp '2025-01-01', timestamp '2026-10-01', interval '3 months') k
  where a.platform = 'facebook' and a.connected) q;
