-- Uitgevoerd op 22 december 2026. Instagram-posts van een ander account waar wij medeauteur van zijn.
-- Alleen een nieuwe tabel: posts en post_metrics blijven ongewijzigd, zodat samenwerkingen
-- nergens ongemerkt als eigen post meetellen.
--   own    het andere account is ook van ons; die post staat al in posts en krijgt daar een label
--   views  alleen bij reels; leeg = niet geleverd. Bereik geeft Meta niet voor posts van een ander.
create table public.collab_posts (
  account_id uuid not null references public.social_accounts(id) on delete cascade,
  location_id text not null,
  external_id text not null,
  username text,
  own boolean not null default false,
  published_at timestamptz not null,
  published_local timestamp generated always as (published_at at time zone 'Europe/Amsterdam') stored,
  media_type text not null,
  caption text,
  permalink text,
  thumbnail_url text,
  likes int, comments int, shares int, saves int, views int,
  updated_at timestamptz not null default now(),
  primary key (account_id, external_id)
);
alter table public.collab_posts enable row level security;
create policy "samenwerkingen per locatie" on public.collab_posts for select to authenticated
  using (location_id in (select public.visible_location_ids()));
revoke all on public.collab_posts from anon, authenticated;
grant select on public.collab_posts to authenticated;
grant all on public.collab_posts to service_role;
