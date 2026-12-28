-- Instagram-volgers per dag van voor onze eerste eigen stand (10 november 2026), uit
-- active_follower_count. Eigen kolom: followers_total (onze eigen dagstand) blijft ongewijzigd.
-- Heeft op zichzelf geen effect op het dashboard.
alter table public.account_daily add column followers_meta int check (followers_meta > 0);
