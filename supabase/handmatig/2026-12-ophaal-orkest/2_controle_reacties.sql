-- Alleen lezen. Is elke dag er? Verwacht: 243 dagen per pagina, ontbreekt leeg.
-- zonder_getal = Meta gaf voor die dag een leeg antwoord; dat is onbekend, geen 0.
select a.location_id, count(*) as verwacht, count(r.dag) as aanwezig,
  count(*) filter (where r.dag is not null and r.totaal is null) as zonder_getal,
  array_agg(d::date order by d) filter (where r.dag is null) as ontbreekt
from public.social_accounts a
cross join generate_series(timestamp '2025-01-01', timestamp '2025-08-31', interval '1 day') d
left join ruw.fb_reacties_dag r on r.account_id = a.id and r.dag = d::date and r.ronde = 'redden-2025'
where a.platform = 'facebook'
group by a.location_id order by a.location_id;
