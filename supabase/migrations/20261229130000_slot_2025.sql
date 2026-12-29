-- Slot op alle organische cijfers van vóór 1 januari 2026 (akkoord van Job, 29 december 2026).
--   toevoegen of wijzigen  wordt overgeslagen, zodat een import of ophaalronde veilig doorloopt
--   verwijderen            geeft een foutmelding
--   uitzonderingen         advertenties (source = 'ads') en de voorbeeldplaatjes van posts
-- Bewust openen, alleen met SQL en binnen één transactie:
--   begin; set local app.slot_open = 'reden'; ... ; commit;
-- Elke wijziging met het slot open komt in ruw.slot_log, met de oude regel erbij.
-- Terugdraaien: drop trigger a_slot / a_slot_leeg op de zeven tabellen, daarna drop function ruw.slot_bewaken(), ruw.slot_leegmaken().
create table ruw.slot_log (
  id bigint generated always as identity primary key,
  op timestamptz not null default now(),
  tabel text not null, actie text not null, reden text not null, oud jsonb
);
revoke all on ruw.slot_log from public, anon, authenticated;

create function ruw.slot_bewaken() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  grens constant date := date '2026-01-01';
  r jsonb; vast boolean := false; reden text := nullif(current_setting('app.slot_open', true), '');
begin
  -- Bij wijzigen telt de oude én de nieuwe regel: er mag ook niets naar 2025 verschuiven.
  for r in select x from unnest(array[case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end]) x where x is not null loop
    vast := vast or case tg_table_name
      when 'account_daily' then (r->>'day')::date < grens
      when 'account_month_totals' then (r->>'month')::date < grens
      when 'account_month_manual' then (r->>'month')::date < grens
      when 'posts' then coalesce(r->>'source', '') <> 'ads' and ((r->>'published_at')::timestamptz at time zone 'Europe/Amsterdam') < grens
      when 'collab_posts' then ((r->>'published_at')::timestamptz at time zone 'Europe/Amsterdam') < grens
      else exists (select 1 from public.posts p where p.id = (r->>'post_id')::uuid and coalesce(p.source, '') <> 'ads'
        and (p.published_at at time zone 'Europe/Amsterdam') < grens)
    end;
  end loop;
  if vast and reden is not null then
    insert into ruw.slot_log (tabel, actie, reden, oud) values (tg_table_name, tg_op, reden, case when tg_op <> 'INSERT' then to_jsonb(old) end);
  elsif vast and tg_op = 'DELETE' then
    raise exception 'Cijfers tot en met 2025 staan vast (%). Openen kan met: set local app.slot_open = ''reden''.', tg_table_name;
  elsif vast and tg_op = 'UPDATE' and tg_table_name = 'posts'
    and to_jsonb(new) - array['thumbnail_url', 'thumbnail_path', 'updated_at'] = to_jsonb(old) - array['thumbnail_url', 'thumbnail_path', 'updated_at'] then
    return new;
  elsif vast then
    return null;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create function ruw.slot_leegmaken() returns trigger language plpgsql set search_path = '' as $$
begin
  if nullif(current_setting('app.slot_open', true), '') is null then
    raise exception 'Leegmaken kan niet: in % staan cijfers tot en met 2025 die vastliggen.', tg_table_name;
  end if;
  return null;
end $$;
revoke all on function ruw.slot_bewaken(), ruw.slot_leegmaken() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['posts', 'post_metrics', 'account_daily', 'account_month_totals', 'account_month_manual', 'fb_post_activity', 'collab_posts'] loop
    execute format('create trigger a_slot before insert or update or delete on public.%I for each row execute function ruw.slot_bewaken()', t);
    execute format('create trigger a_slot_leeg before truncate on public.%I for each statement execute function ruw.slot_leegmaken()', t);
  end loop;
end $$;
