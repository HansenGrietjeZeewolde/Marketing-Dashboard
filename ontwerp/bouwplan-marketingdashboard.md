# Bouwplan marketingdashboard v2 – voor Claude Code (stand 10 december 2026)

Lees eerst `claude/overdracht-marketingdashboard.md` (techniek, data, valkuilen). Dit plan vervangt het bouwplan onderaan dat document.

## Doel
Het **bestaande** marketingdashboard aanpassen aan het definitieve ontwerp. Het is een werkinstrument voor marketing ter voorbereiding op het afdelingsoverleg. Het blijft dezelfde app: dezelfde repo, hetzelfde Vercel-project en adres, dezelfde Supabase en dezelfde login. Gebruikers merken alleen dat de schermen veranderen.

## Referenties
- **Ontwerp (canvas):** https://claude.ai/artifact/YaDY7SoZFNSvpsvAkqfGLb
  - **Rij "Definitief in de stijl van het portaal" (`PDef-*.dc.html`)** is de visuele referentie: Data-overzicht, Posts, Advertenties, Beheer, Mini-overzicht.
  - Rij "Definitief" (`Def-*.dc.html`) heeft dezelfde werking in de oude stijl.
  - Alle knoppen, filters en tellingen in die schermen werken; open ze in de prototypeweergave. De logica (filteren, sorteren, periodes, uitnodigen) staat in het `<script>`-blok van elk bestand en is bruikbaar als specificatie.
- **Portaalontwerp:** GitHub `HansenGrietjeZeewolde/HG-Portaal` (map met ontwerpen en `PROMPT-CLAUDE-CODE.md`). Daar staan de afspraken voor rollen, de tabel `rol_rechten` en de stijl.
- **Huidige code:** GitHub `HansenGrietjeZeewolde/Marketing-Dashboard`. De Supabase-migraties en de Edge Functions `meta-connect`, `meta-sync` en `ai-summary` blijven in gebruik.

## Afspraken vooraf
- **Opzet: een aanpassing, geen nieuwe app.**
  - Repo `HansenGrietjeZeewolde/Marketing-Dashboard`, Vercel-project `marketing-dashboard-si1c` (zelfde adres), Supabase `saitgqruilgryftbxhtk`.
  - De huidige opzet blijft: een statische site met ES-modules, zonder build-stap.
  - Hergebruik wat er is:
    - `js/api.js`: Supabase-aanroepen, ophalen in delen van 1000.
    - `js/data.js`: rekenwerk zoals `monthKpis`, `followers` en `topAndBottom`.
    - De bestaande migraties en Edge Functions.
  - Vervang vooral `js/views/*`, `css/app.css` en `index.html`, en de tabs: Data-overzicht, Posts, Advertenties, Beheer en Mini-overzicht.
  - Een grafiekbibliotheek mag via een CDN-import als dat eenvoudiger is dan eigen SVG.
- **Supabase-project:** het portaal gaat later óók dit Supabase-project gebruiken. Er komt dus geen tweede project. Bij de overstap naar het portaal verhuizen de schermen naar de opzet van het portaal; houd daarom rekenwerk (`data.js`) en weergave (`views`) gescheiden.
- **Werkwijze:**
  - Werk op een nieuwe branch `v2`. Laat de huidige site op `main` online tot v2 klaar is.
  - Niets verwijderen of naar `main` mergen zonder akkoord van Job.
  - Geheimen nooit in code of chat; die zet Job in Supabase of Vercel.
- **Taal:** de interface is in het Nederlands, getallen in Nederlandse notatie (`toLocaleString('nl-NL')`).

## Stijl (overnemen uit `PDef-*`)
- **Lettertype:** Nunito (400–800).
- **Achtergrond:** #EEF4FB met zachte radiale vlekken in roze, lila en geel, zoals in het portaal. Kaarten zijn wit met rand #ECE6F3.
- **Tekstkleuren:** tekst #2B1E3F en grijze tekst #6B5E7A.
- **Accentkleuren:** hoofdkleur #C8283C. Vergelijkingsperiode #F4A27E, met lichte variant #FCE3D7.
- **Locatiekleuren:**

  | Locatie | Code | Kleur | Tekst op de kleur |
  |---|---|---|---|
  | Hans & Grietje | `hg` | #E41C2D | wit |
  | Het Grote Kabouterbos | `kbb` | #D99A1F | donker |
  | Heksenblotevoetenpad | `hbvp` | #3F7A46 | wit |
  | De Betovering | `bb` | #6B4596 | wit |

- **Ronde hoeken:** kaarten 20 px, knoppen en velden 14 px, kleine elementen 10 px.
- **Kop:** H&G-logo, een scheidingslijn, "Marketingdashboard" in zwart, en tabs. De actieve tab heeft achtergrond #FBEFF1 met rode tekst.

## Gedeelde onderdelen (eerst bouwen, als modules in `js/components/`)
1. **`PeriodePicker`**, op Data-overzicht, Posts en Advertenties hetzelfde:
   - Knoppen: Deze maand · Vorige maand · Dit kwartaal · Dit jaar · Zelf kiezen…
   - Advertenties heeft vooraan ook "Doorlopend" (de hele looptijd per advertentie).
   - Naast de knoppen staat de gekozen periode in woorden, zoals "okt 2026".
   - "Zelf kiezen" klapt een maandenbalk open: alle maanden vanaf januari 2025, eerst een beginmaand en dan een eindmaand klikken. "Klaar" klapt hem dicht.
   - Alleen op Data-overzicht staan in de opengeklapte balk ook de vergelijkingsopties: Periode ervoor · Zelfde periode vorig jaar · Niet vergelijken. De standaard is "periode ervoor"; die staat klein naast de periode ("vergeleken met sep 2026").
   - De periode staat in de URL (`?van=2026-10&tot=2026-10`), zodat een link precies dezelfde weergave opent.
2. **Keuzeknoppen:**
   - `LocatieChips`: "Alle locaties" plus de vier locaties. Gekozen = gevuld in de locatiekleur, niet gekozen = wit met een gekleurde rand.
   - `Segment`: bijvoorbeeld Beide · Facebook · Instagram.
3. **Overig:** `KpiKaart`, `Tabel` (sorteren op kolom, bladeren per 12), `Lijngrafiek` en `Staafgrafiek` (Recharts of eigen SVG), `DownloadKnop` (Excel via SheetJS, met precies de gefilterde rijen).

## Schermen

### 1. Data-overzicht (bestaande tab, vernieuwd)
- **Filterblok:**
  - PeriodePicker met vergelijking.
  - Platform: Beide · Facebook · Instagram.
  - Bron: Organisch + advertenties (standaard) · Organisch · Advertenties.
  - LocatieChips: één locatie kiezen filtert de tabel per locatie en de kerncijfers.
  - Knop Download.
- **Kerncijfers:** Volgers, Weergaven, Bereik, Interacties, Engagement rate. Bij elk cijfer staat de vergelijkingsperiode en het verschil.
- **Bereik per maand:** staafgrafiek van januari 2025 tot nu. De gekozen periode is rood, de vergelijking oranje.
- **Verloop volgers:** lijnen voor 2025 en 2026, met een tabel per maand (2025, 2026, verschil, groei %).
- **Tabel per locatie, beste momenten (dag × dagdeel) en wat werkt per soort post:** zoals in het ontwerp.
- **Organisch of betaald:**
  - Weergaven en interacties worden gesplitst met Meta's `is_from_ads`.
  - Bereik kan Meta niet splitsen. Laat bij "Organisch" of "Advertenties" een korte melding zien dat bereik het totaal blijft.

### 2. Posts (bestaande tab, vernieuwd)
- **Eén filterblok bovenaan, dat geldt voor de top 3 én de lijst:**
  - PeriodePicker, zonder vergelijking.
  - LocatieChips.
  - Platform: Beide · Facebook · Instagram.
  - Soort post: Alles · Reels · Foto's · Carrousels.
  - Organisch of advertentie: Beide · Organisch · Advertenties.
  - "Filters wissen" verschijnt zodra er iets afwijkt van de standaard.
- **Regel onder de titel:** wat er gekozen is en hoeveel posts, waarvan hoeveel advertenties.
- **Top 3 beste en slechtste:** rangschikken op Bereik · Weergaven · Interacties. Advertenties krijgen het label "Advertentie".
- **Alle posts:**
  - Zoeken in alle tekstvelden.
  - Sorteren op elke cijferkolom.
  - Bladeren per 12.
  - "Download selectie" downloadt de gefilterde lijst.

### 3. Advertenties (nieuwe tab)
- **Filters:**
  - PeriodePicker met "Doorlopend".
  - Account: chips Alle accounts plus de vier locaties.
  - Advertentie: een **uitklaplijst**, geen losse knoppen. De lijst bevat alleen de advertenties die passen bij het gekozen account en de periode.
- **Kerncijfers:**
  - Uitgaven, Betaalde weergaven, Linkklikken, Kosten per klik.
  - Conversies en Kosten per conversie werken alleen met een Meta-pixel. Zonder pixel tonen die kaarten "–" en een uitleg.
- **Verder:** organisch tegenover betaald per locatie (op weergaven), wat een euro oplevert per doel, een campagnetabel en een Excel-download.
- **Locatie van een campagne:** die volgt uit de campagnenaam, die begint met een locatiecode ("HG – …"). Leg de koppeling vast in een tabel, zodat een verkeerd benoemde campagne met de hand goed te zetten is.

### 4. Beheer (bestaande tab, vernieuwd; alleen rol Beheer)
- **Wie heeft toegang:** een lijst die je hier alleen kunt bekijken, met Naam, Rol in het portaal, Ziet in dit dashboard, Locaties en Status (Actief of Uitgenodigd).
  - Beheer ziet alles, ook dit Beheer-scherm.
  - Management en Marketing zien alles behalve Beheer.
  - Andere portaalrollen zien het dashboard niet.
- **Iemand uitnodigen:** de velden Naam, E-mail en Rol (Marketing of Management).
  - De uitnodiging loopt via Supabase Auth en maakt een portaalaccount aan.
  - Andere wijzigingen gaan via de knop "Beheren in het portaal". Tot het portaal er is, verwijst die knop naar een eenvoudige portaal-gebruikerspagina of is hij uitgeschakeld.
- **Koppelingen:** Meta (organisch), Meta-advertenties (`ads_read`), AI-samenvatting (`ANTHROPIC_API_KEY`) en TikTok (later). Per koppeling een status en een knop.
- **Ophaalrondes:** de laatste runs uit `sync_runs` en een knop "Nu ophalen".

### 5. Mini-overzicht (nieuwe tab)
- Alleen lezen.
- Kies een locatie en een periode.
- Een kernzin, vier cijfers (volgers, bereik, weergaven, interacties, met het verschil met de vorige maand), een **lijngrafiek** van het bereik per maand met getallen bij de punten, en de best bekeken posts.
- De rol "leidinggevende met eigen locatie" komt later en bouwen we nu niet.

## Database (migraties in `supabase/migrations`)
1. **Rollen, aansluitend op het portaal:**
   - `profiles` krijgt `naam` en `rol`. De rollen zijn `beheer`, `management`, `marketing` en later andere portaalrollen.
   - Een tabel `rol_rechten (rol, app, mag)` volgens het portaalontwerp.
   - RLS: alleen rollen met recht op de app `marketing` lezen de marketingtabellen, en alleen `beheer` schrijft koppelingen.
   - Zet Job op `beheer` en Anouk op `marketing`. Vraag Job eerst of Anouk beheer moet worden.
2. **Posts:**
   - De kolom `is_ad`.
   - Weergaven en interacties gesplitst in organisch en betaald.
   - De kolom `thumbnail_path`, voor afbeeldingen in Storage.
3. **Advertenties:**
   - De tabellen `ad_accounts`, `ad_campaigns` (met `location_id` en `started_at`/`ended_at`) en `ad_insights_daily` (per advertentie per dag: uitgaven, weergaven, bereik, linkklikken, conversies, platform).
   - Advertentieposts die nooit als gewone post op de pagina stonden, komen in `posts` met `is_ad = true`, via de `effective_object_story_id` van de creative.
4. **Views:** maandtotalen per locatie, platform en bron. Gebruik voor bereik in perioden langer dan een maand de som per post, net als nu.

## Ophalen (Edge Functions)
1. **`meta-sync`:**
   - `is_from_ads`-splitsing opslaan.
   - Afbeeldingen naar Supabase Storage kopiëren, want Meta-links verlopen.
2. **Nieuwe functie `meta-ads-sync`:**
   - Haalt via de Marketing API Insights per advertentie per dag op: `spend`, `impressions`, `reach`, `inline_link_clicks`, `actions` en `cost_per_action_type`, uitgesplitst naar `publisher_platform`.
   - Draait elke nacht, na de organische ronde.
3. **`meta-connect`:**
   - Eén koppeling, op naam van de hoofdbeheerder van het advertentieaccount, met de pagina's én het advertentieaccount aangevinkt.
   - Na het koppelen staat de bron van de sleutel in Beheer, zodat het niet meer aan Job hangt.
4. **Planning (pg_cron):** 03:30 organisch (35 dagen, op zondag 90), daarna advertenties (35 dagen).

## Bouwvolgorde en wanneer een stap klaar is
1. **Opzet:** branch `v2` van de bestaande repo. Nieuwe stijl (`css/app.css`: Nunito, kleuren, achtergrond), nieuwe kop en tabs. Inloggen blijft zoals het is. *Klaar als* inloggen werkt en de vijf tabs in de nieuwe stijl zichtbaar zijn op een preview-deploy van Vercel.
2. **Gedeelde onderdelen** (PeriodePicker en de rest). *Klaar als* ze los werken op een testpagina, met de periode in de URL.
3. **Database en RLS.** *Klaar als* een testgebruiker met de rol marketing alles leest behalve Beheer, en een gebruiker zonder recht niets leest.
4. **Data-overzicht** op echte data. *Klaar als* de cijfers voor oktober 2026 per locatie gelijk zijn aan die in het huidige live dashboard.
5. **Posts.** *Klaar als* alle filters, zoeken, sorteren, bladeren en de download werken, en de download precies de gefilterde rijen bevat.
6. **Mini-overzicht.**
7. **Beheer**, met uitnodigen via Supabase Auth. Eerst Site URL en SMTP instellen.
8. **Advertenties.** Pas bouwen nadat de hoofdbeheerder heeft gekoppeld met `ads_read`; tot die tijd met lege staat en uitleg.
9. **Testen** met echte data. Daarna een preview-link voor Job en Anouk, hun feedback verwerken, en pas na akkoord naar `main` en het productieadres.

## Wat Job zelf moet doen
- **Meta:** geef de hoofdbeheerder van het advertentieaccount de rol Beheerder op de Meta-app en in het bedrijfsportfolio. Laat hem koppelen, met de pagina's én het advertentieaccount aangevinkt.
- **Supabase:** stel de Site URL en een eigen SMTP-dienst in (bijvoorbeeld Resend) voor de uitnodigingsmails. Zet eventueel `ANTHROPIC_API_KEY` erbij.
- **Website:** zoek uit of er een Meta-pixel staat; zonder pixel zijn er geen conversies.
- **Campagnenamen:** spreek af dat ze voortaan beginnen met de locatiecode ("HG – …", "KBB – …", "HBVP – …", "BB – …").

## Startopdracht voor Claude Code
> Lees `claude/bouwplan-marketingdashboard.md` en `claude/overdracht-marketingdashboard.md` in dit project. Dit is een aanpassing van het bestaande marketingdashboard. Kloon `HansenGrietjeZeewolde/Marketing-Dashboard`, lees eerst de bestaande code (`js/api.js`, `js/data.js`, `js/views/`, `supabase/`), maak branch `v2` en begin bij stap 1 van de bouwvolgorde. Gebruik de schermen `PDef-*.dc.html` uit het canvas https://claude.ai/artifact/YaDY7SoZFNSvpsvAkqfGLb als ontwerp en hun scriptblok als specificatie van de werking. Werk stap voor stap, laat na elke stap een preview-link zien, en vraag akkoord voordat je iets verwijdert of naar `main` zet. Houd je antwoorden kort en in het Nederlands.
