# Regels voor het ophalen

Elke agent leest dit eerst. Alleen de dirigent wijzigt dit bestand en de functie `meta-ophaal-orkest`.
Pas nooit een regel of grens aan om een controle te laten slagen.

## Veiligheid
- Niets live zetten in Supabase zonder akkoord van de gebruiker: geen migratie, functie of data.
- Toon, bewaar of log nooit sleutels of tokens, en nooit een volledig antwoord van Meta.
- De repo is openbaar: geen posts, cijfers of rapporten erin. Die horen in `ophaal/logboek/` (staat in `.gitignore`).
- Alleen de ruwe laag (schema `ruw`) krijgt data. Dashboardtabellen, bestaande functies, geplande taken en
  `tijdelijk-test-oude-posts` blijven ongemoeid. Oude dagcijfers van Instagram-interacties nooit overschrijven.
- Business Suite openen we niet; dat doet de andere chat.

## Wat telt als post
- **Facebook:** alles uit `/{pagina}/feed` waarvan `from` de pagina zelf is. Niet `/posts`: die slaat reels van vóór
  oktober 2025 over. Berichten van bezoekers tellen niet (`van_anderen`). Ontbreekt de afzender, dan telt het bericht
  niet mee en is de maand `onvolledig`.
- **Instagram:** alles uit `/{account}/media`. Verhalen zitten daar niet in en tellen niet als post. Samenwerkingen op het
  account van een ander ook niet.
- Een post telt één keer, op het nummer van Meta.
- **Oude jaren op Facebook:** gedeelde evenementen, gedeelde berichten van anderen en lege statusupdates kunnen
  ontbreken, ook als ze in Business Suite staan. Meta geeft ze dan via geen enkele lijst; dat is geen fout in het
  script. Een ontbrekende post is pas verklaard als in Business Suite is nagekeken dat het zo'n bericht is.
- **Facebook-verhalen** zijn geen posts. Ze komen uit `/{pagina}/stories` en staan apart in `ruw.fb_verhalen`, met
  `reacties` en `gedeeld`. Instagram geeft oude verhalen niet.

## Tijd en periode
- Tijdstippen bewaren we in UTC.
- Periodes en maanden van posts zijn Nederlandse kalenderdagen. `van` telt mee, `tot` niet.
- Dagcijfers van een pagina zijn Meta-dagen (Californië): `end_time` min 12 uur geeft de dag.
- Business Suite kan een post rond middernacht in een andere maand zetten. Vergelijk dan op tijdstip.
- Niets ophalen tussen 10:00 en 13:30 Nederlandse tijd. Vanaf 50% van Meta's limiet pauzeert de functie zelf.

## Ronde
- Een ronde is een vaste opname: een regel wordt nooit overschreven. Opnieuw meten = een nieuwe ronde.
- Namen: `redden-2025` (reacties per dag), `verhalen-2025` (Facebook-verhalen), `proef-1`, `proef-2` (Hans & Grietje 2025), `rest-1` (fase 3).

## Velden

| Veld | Facebook | Instagram |
|---|---|---|
| likes | alle soorten reacties samen | `like_count` |
| opmerkingen | `comments.filter(stream).summary`, dus met antwoorden | `comments_count` |
| gedeeld | `shares.count` | `shares` |
| opgeslagen | leeg, geeft Meta niet | `saved` |
| bereik | `post_total_media_view_unique` (kijkers) | `reach` |
| weergaven | `post_media_view` | `views` |

`soort` volgt de indeling van het dashboard, `soort_meta` is de naam die Meta gebruikt.

## Lege waarden
- Onbekend is leeg, nooit 0. Verzin of schat niets.
- Facebook laat `gedeeld` weg als een post niet gedeeld is of als het onbekend is. Dat blijft dus leeg.
- Een dag met een leeg antwoord (`{}`) heeft `soorten = {}` en een leeg `totaal`. Een dag zonder regel is niet geleverd.
- Een dag zonder getal is geen 0 interacties. Dit cijfer telt waarschijnlijk alleen reacties op posts, niet op verhalen.
- Geeft Meta zelf 0, dan bewaren we 0. `melding` zegt waarom een cijfer ontbreekt, als Meta een foutcode gaf.

## Controleren
- **Blind:** de controlelijst bevat nooit onze aantallen, likes of opmerkingen. Alleen datum, link en soort.
- 20 posts per account, willekeurig met een vast startgetal en verspreid over het jaar. Noteer het startgetal.
- Bij het tellen is elk verschil een afwijking. Bij likes en opmerkingen mag het verschil 2 zijn, of 2% als dat meer is.
- Oordeel over een afwijking: **verklaard** (met bewijs), **fout** of **onbekend**.
- Wat niet gecontroleerd kon worden, noemen we apart en nooit "goed". Na drie mislukte pogingen: stoppen en voorleggen.
