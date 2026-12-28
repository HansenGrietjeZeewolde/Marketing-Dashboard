# H&G marketingdashboard

Dashboard met de organische Facebook- en Instagram-cijfers van Hans & Grietje,
Het Grote Kabouterbos, Heksenblotevoetenpad en De Betovering. De cijfers komen
elke dag automatisch binnen via de Meta-koppeling; niemand hoeft meer te
exporteren of over te typen.

## Hoe het werkt

```
Meta (Facebook + Instagram)
   │  elke dag 09:30 UTC: Edge Function meta-sync
   ▼
Supabase (database, inloggen, rechten per vestiging)
   │  alleen-lezen voor de ingelogde gebruiker
   ▼
Dashboard op Vercel (deze map: statische site, geen build-stap)
```

| Onderdeel | Waar |
| --- | --- |
| Pagina's (overzicht, analyse, beheer, inloggen) | `index.html`, `css/`, `js/` |
| Database, rechten, nachtelijke taak | `supabase/migrations/` |
| Meta koppelen / ophalen / AI-samenvatting | `supabase/functions/meta-connect`, `meta-sync`, `ai-summary` |
| Startdata uit de exports van juni/juli 2026 | `supabase/seed_import_2026.sql` (al geladen) |

Rollen: **management** ziet alleen het overzicht, **marketing** ook de analyse en
evenementen, **beheerder** alles plus het beheerscherm. Wie welke vestiging ziet,
regelt de database (Row Level Security), niet de website.

Nieuwe policies: geen functie per regel (`can_see_location(location_id)`), maar
één keer uitrekenen en vergelijken, anders loopt inloggen tegen de statement
timeout aan:

```sql
using (location_id in (select public.visible_location_ids()))
using (campaign_id in (select public.visible_campaign_ids()))
using ((select public.is_admin()))
```

## Supabase-project

`Project marketingdashboard` (ref `saitgqruilgryftbxhtk`) in de organisatie
Hans & Grietje. Schema, functies en nachtelijke taak staan er al in.

## Nog in te stellen (eenmalig)

1. **Inloggen.** Supabase → Authentication → URL Configuration:
   *Site URL* = het Vercel-adres van het dashboard, en hetzelfde adres bij
   *Redirect URLs*. Maak daarna onder Authentication → Users het account
   `hansengrietjezeewolde@outlook.com` aan (Invite user). Dat account wordt
   automatisch beheerder met toegang tot alle vestigingen.
2. **E-mail.** De ingebouwde mailer van Supabase verstuurt maar een paar mails per
   uur. Stel onder Authentication → Emails → SMTP een eigen mailprovider in
   (bijvoorbeeld Resend).
3. **Meta-app.** Op developers.facebook.com een app maken (zakelijk type) met de
   producten *Facebook Login for Business* en *Instagram API with Facebook Login*.
   Geldige OAuth-redirect-URI:
   `https://saitgqruilgryftbxhtk.supabase.co/functions/v1/meta-connect`
4. **Geheimen in Supabase** (Edge Functions → Secrets):
   `META_APP_ID`, `META_APP_SECRET`, `META_CONFIG_ID` (bij Facebook Login for
   Business), `SITE_URL` (het Vercel-adres) en, voor de
   AI-samenvatting, `ANTHROPIC_API_KEY`. Optioneel `META_GRAPH_VERSION`
   (standaard `v25.0`).
5. **Koppelen.** Log in als beheerder → Beheer → *Koppel Meta-account* → inloggen
   bij Facebook en de vier pagina's (met hun Instagram-accounts) aanvinken.
   Daarna *Nu ophalen*. Vanaf dan gaat het elke dag vanzelf.

## Wat Meta levert (en wat niet)

- Instagram per post: bereik, weergaven, likes, reacties, shares, **saves**,
  nieuwe volgers, profielbezoeken, kijktijd van reels. Per account: volgers,
  nieuwe/vertrokken volgers, bereik bij volgers en niet-volgers, doelgroep
  (vanaf 100 volgers).
- **Bereik per maand** (`account_month_totals.reach`, functie `meta-maandbereik`): uniek over de
  hele kalendermaand, zoals in Business Suite. Dagbereik optellen telt mensen dubbel en heet in
  het dashboard daarom nergens bereik. Instagram vanaf januari 2025, Facebook vanaf mei 2025.
- **Ontbreekt een cijfer** voor (een deel van) een maand, dan staat er “–” en wordt er niet
  vergeleken. Instagram-weergaven en -interacties zijn er vanaf september 2025.
- **Instagram-interacties per maand** (`account_month_totals.interactions`): Meta telt sinds
  december 2026 anders, ook voor oude maanden, en komt lager uit dan Business Suite. Het
  dashboard gebruikt alleen deze telling; de oude dagcijfers blijven bewaard in `account_daily`.
- **Facebook-interacties** (`account_month_totals.interactions_calc`, functie
  `meta-facebook-interacties`, vanaf september 2025) berekenen we zelf, want Meta levert ze niet.
  Het is een benadering: getoetst aan Business Suite 3 tot 5% te laag in totaal, per locatie
  soms meer. Daarom geen vergelijking met andere perioden en geen engagement rate.
  Elke dag 11:15 UTC voor de vorige en lopende maand; `interactions_calc_until` zegt t/m welke dag.
- **Interacties per Facebook-post** (`fb_post_activity`): likes, reacties en gedeeld, ook op
  gedeelde berichten. Zonder opgeslagen, dus lager dan in Business Suite.
- **Lopende maand**: weergaven tellen alleen volledige Meta-dagen (een dag is om 08:00 UTC de dag erna
  voorbij) en worden vergeleken met dezelfde dagen van de andere periode. Verwachting = stand ÷
  volledige dagen × dagen in de maand, vanaf 7 dagen; nooit voor bereik.
- **Begindata** per cijfer en kanaal staan alleen in `js/begindata.js`.
- **Advertenties** staan achter één schakelaar: `ADVERTENTIES_AAN` in `js/config.js`. Uit op deze
  branch, aan op `feature/advertenties`. Het ophalen loopt in beide gevallen door.
- **Hoe lang een post wordt bijgewerkt**: tot 35 dagen oud elke dag, tot 90 dagen elke zondag, daarna niet meer.
- **Samenwerkingen** (`collab_posts`, functie `meta-samenwerkingen`): Instagram-posts van een
  ander account waar wij medeauteur van zijn. Meta geeft daarvan geen bereik, en weergaven
  alleen bij reels. Ze staan apart van de eigen posts en tellen nergens anders mee.
- **Interacties van oude dagen** (`account_daily.total_interactions`) overschrijft `meta-sync`
  niet: alleen de laatste 7 dagen en dagen zonder cijfer.
- **Advertenties tellen niet als post**; varianten met dezelfde tekst staan op één regel.
- Facebook per post: weergaven, kijkers (unieke weergaven), reacties,
  opmerkingen, deelacties, klikken, videokijktijd. **Geen saves.**
- Cijfers lopen tot 48 uur achter; Meta bewaart maximaal 2 jaar. Daarom slaat
  het systeem elke dag een momentopname op (`post_metrics`, `account_daily`).

## Lokaal bekijken

Open de map met een eenvoudige webserver, bijvoorbeeld
`python3 -m http.server 8000`, en ga naar http://localhost:8000.
