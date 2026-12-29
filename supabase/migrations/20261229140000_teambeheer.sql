-- Rollen en mensen beheren vanuit het Beheer-scherm. Alleen toevoegingen.
-- rollen: naam per rol en welke schermen die ziet (schermen = null: alles behalve Beheer).
-- Beheer (admin) ziet altijd alles. Schrijven gaat alleen via de functie team-beheer.
create table public.rollen (
  rol text primary key check (rol ~ '^[a-z][a-z_-]*$'),
  naam text not null check (length(trim(naam)) between 2 and 40),
  schermen text[],
  vast boolean not null default false,   -- vaste rollen kun je niet verwijderen
  created_at timestamptz not null default now()
);
insert into public.rollen (rol, naam, vast) values ('admin', 'Beheer', true), ('management', 'Management', true), ('marketing', 'Marketing', true);
alter table public.rollen enable row level security;
create policy "rollen lezen" on public.rollen for select to authenticated using (true);
revoke all on public.rollen from anon, authenticated;
grant select on public.rollen to authenticated;
grant all on public.rollen to service_role;

-- Persoonlijke links om een wachtwoord te kiezen. Alleen de hash staat hier, nooit de link zelf.
create table public.toegang_links (
  user_id uuid primary key references auth.users(id) on delete cascade,   -- één geldige link per persoon
  hash text not null unique,
  verloopt_op timestamptz not null,
  gebruikt_op timestamptz,
  gemaakt_door uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.toegang_links enable row level security;   -- geen regels: alleen de functie kan erbij
revoke all on public.toegang_links from anon, authenticated;
grant all on public.toegang_links to service_role;
