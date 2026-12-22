-- Tabel en meta-sync live sinds 22 december 2026; eerdere posts via supabase/handmatig/2026-12-facebook-posts. Interacties per Facebook-post volgens post_activity_by_action_type.
-- Dit telt ook reacties op gedeelde berichten en antwoorden mee en ligt daardoor dichter bij
-- Business Suite dan de tellers van de post zelf. Opgeslagen geeft Meta per post niet.
-- Alleen een nieuwe tabel, één regel per post: post_metrics en post_stats blijven ongewijzigd.
create table public.fb_post_activity (
  post_id uuid primary key references public.posts(id) on delete cascade,
  location_id text not null,
  likes int not null, comments int not null, shares int not null,
  updated_at timestamptz not null default now()
);
alter table public.fb_post_activity enable row level security;
create policy "facebook-interacties per locatie" on public.fb_post_activity for select to authenticated
  using (location_id in (select public.visible_location_ids()));
revoke all on public.fb_post_activity from anon, authenticated;
grant select on public.fb_post_activity to authenticated;
grant all on public.fb_post_activity to service_role;
