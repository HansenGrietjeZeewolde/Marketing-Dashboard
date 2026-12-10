# Ontwerp marketingdashboard (definitief, 10 december 2026)

Export van het Claude Design-canvas https://claude.ai/artifact/YaDY7SoZFNSvpsvAkqfGLb

- `portaalstijl/` – **de referentie om te bouwen** (Nunito, portaalachtergrond, rood accent).
  - `PDef-Main.dc.html` Data-overzicht · `PDef-Posts.dc.html` Posts · `PDef-Ads.dc.html` Advertenties · `PDef-Beheer.dc.html` Beheer · `PDef-Mini.dc.html` Mini-overzicht
- `oude-stijl/` – dezelfde schermen en werking in de oude stijl (plus `Def-Periode-alternatieven.dc.html`, de vier geteste varianten voor de periodekeuze).
- `bouwplan-marketingdashboard.md` – het bouwplan voor Claude Code.

Over de bestanden: elk `.dc.html`-bestand is één scherm. De opmaak staat in de HTML (inline styles), `{{...}}` zijn waarden die het `<script type="text/x-dc">`-blok onderaan uitrekent. Dat scriptblok beschrijft de werking (filters, periodekeuze, sorteren, bladeren, uitnodigen) en is bedoeld als specificatie, niet om letterlijk over te nemen. De cijfers zijn voorbeelddata; in de echte app komen ze uit Supabase. Het H&G-logo verwijst naar een upload in het canvas (`/_blob/...`); gebruik in de app het logo uit de repo.
