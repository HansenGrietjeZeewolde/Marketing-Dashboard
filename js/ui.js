// Kopbalk met tabs, en de lijst met schermen.
// Alles wat uit de database of van Meta komt, gaat door esc() voordat het in HTML belandt.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Schermen (tabs). Beheer alleen voor de rol beheer; de rest voor iedereen met toegang tot het dashboard.
export const VIEWS = [
  { id: 'data', label: 'Data-overzicht' },
  { id: 'posts', label: 'Posts' },
  { id: 'tijdlijn', label: 'Tijdlijn' },
  { id: 'regelboek', label: 'Regelboek' },
  { id: 'advertenties', label: 'Advertenties' },
  { id: 'beheer', label: 'Beheer', beheer: true },
  { id: 'mini', label: 'Mini-overzicht' }
];
export const isBeheer = (profile) => ['beheer', 'admin'].includes(profile?.role);

// Welke schermen een rol ziet staat in de tabel rollen; niets ingevuld = alles behalve Beheer.
export const magScherm = (profile, v) => (v.beheer ? isBeheer(profile) : v.id === 'data' || isBeheer(profile) || !profile?.schermen || profile.schermen.includes(v.id));

export function header({ view, location, profile, updated, query }) {
  // Tabs houden de gekozen periode, het platform en de bron vast.
  const keep = new URLSearchParams();
  for (const k of ['j', 'm', 'v', 'g', 'lijn', 'rang', 'van', 'tot', 'vgl', 'p', 'bron']) if (query?.get(k)) keep.set(k, query.get(k));
  const tab = (v) => `<a href="#/${v.id}/${location}?${keep}" ${view === v.id ? 'aria-current="page"' : ''}>${v.label}</a>`;
  return `<header class="top"><div class="top-in">
    <a class="brand" href="#/data/alle?${keep}" aria-label="Naar het data-overzicht">
      <img src="assets/logo.png" alt="Hans &amp; Grietje"><span class="brand-sep" aria-hidden="true"></span><span class="brand-name">Marketingdashboard</span>
    </a>
    <nav class="tabs" aria-label="Schermen">${VIEWS.filter((v) => magScherm(profile, v)).map(tab).join('')}</nav>
    <div class="top-right">
      ${updated ? `<span class="muted small">Laatst bijgewerkt ${esc(updated)}</span>` : ''}
      <button class="linkbtn" data-action="logout" type="button">Uitloggen</button>
    </div>
  </div></header>`;
}
