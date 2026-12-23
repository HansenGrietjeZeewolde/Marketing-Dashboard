-- NOG NIET UITGEVOERD; eerst akkoord. Tot en met welke dag de berekende Facebook-interacties lopen.
-- Zonder deze datum toont het dashboard bij Facebook en "Beide" geen verwachting voor de lopende maand.
-- Volgorde: 1. deze kolom  2. functie meta-facebook-interacties plaatsen
--           3. planning uit 20261222250000 aanzetten (elke dag 11:15 UTC).
-- Terugdraaien: eerst de vorige functie terugzetten, dan
--   alter table public.account_month_totals drop column interactions_calc_until;
alter table public.account_month_totals add column interactions_calc_until date;
