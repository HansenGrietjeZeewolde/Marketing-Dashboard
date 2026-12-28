-- Stap 2. 20 leesverzoeken bij Meta (4 accounts x 5 perioden van hooguit 30 dagen), vanuit de
-- database: het token gaat in de header mee en komt niet in beeld. Noteer het laagste en het
-- hoogste nummer voor stap 3. De antwoorden blijven 6 uur bewaard.
select min(id) as van, max(id) as tot from (
  select net.http_get(
    url := 'https://graph.facebook.com/v25.0/' || a.external_id || '/insights?metric=active_follower_count&period=day'
      || '&since=' || extract(epoch from s at time zone 'UTC')::bigint
      || '&until=' || extract(epoch from least(s + interval '29 days', timestamp '2026-11-10') at time zone 'UTC')::bigint,
    headers := jsonb_build_object('Authorization', 'Bearer ' || t.access_token), timeout_milliseconds := 60000) as id
  from public.social_accounts a
  join private.meta_tokens t on t.account_id = a.id
  cross join generate_series(timestamp '2026-06-25', timestamp '2026-11-09', interval '29 days') s
  where a.connected and a.platform = 'instagram') v;
