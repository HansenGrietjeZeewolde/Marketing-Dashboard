// =====================================================================
// Scherm: Advertenties (ontwerp: ontwerp/portaalstijl/PDef-Ads.dc.html)
// Filterblok (periode met "Doorlopend" · account · advertentie) · zes
// kerncijfers · organisch tegenover betaald · wat leverde een euro op ·
// campagnes (+ Excel). Zonder gekoppeld advertentieaccount: lege staat met uitleg.
// Adres: #/advertenties/alle?periode=doorlopend&acc=hg&camp=<campagne-id>
// =====================================================================
import { ADVERTENTIES_AAN } from '../config.js';
import { loc, revenueAccounts, periodKpis } from '../data.js';
import { parsePeriode, PeriodePicker, MON, FIRST_MONTH, monthRange, currentMonth, shortMonth } from '../components/periode.js';
import { LOCATIE_KLEUR, ZoekKeuze, zoekNorm } from '../components/keuze.js';
import { ui } from '../components/staat.js';
import { Tabel } from '../components/tabel.js';
import { DownloadKnop } from '../components/download.js';
import { esc, attr, nl } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'hbvp', 'bb'];
const eur = (v) => (v === null || v === undefined || Number.isNaN(v) ? '–' : `€ ${Number(v).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const pctTxt = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '–' : `${nl(v * 100, 1)}%`);

// Doel van de campagne (Meta-objective) → groep in "Wat leverde een euro op?"
const DOEL = {
  OUTCOME_TRAFFIC: 'verkeer', LINK_CLICKS: 'verkeer',
  OUTCOME_SALES: 'reserveren', CONVERSIONS: 'reserveren', OUTCOME_LEADS: 'reserveren', LEAD_GENERATION: 'reserveren', PRODUCT_CATALOG_SALES: 'reserveren',
  OUTCOME_AWARENESS: 'bekendheid', REACH: 'bekendheid', BRAND_AWARENESS: 'bekendheid',
  OUTCOME_ENGAGEMENT: 'bekendheid', POST_ENGAGEMENT: 'bekendheid', VIDEO_VIEWS: 'bekendheid', PAGE_LIKES: 'bekendheid'
};
const DOEL_LABEL = { verkeer: 'Verkeer', reserveren: 'Reserveringen', bekendheid: 'Bekendheid', overig: 'Overig' };
const doelOf = (c) => DOEL[c.objective] || 'overig';

function looptijd(c, days) {
  const first = c.started_at ? c.started_at.slice(0, 7) : days[0]?.slice(0, 7);
  const lastDay = c.ended_at && new Date(c.ended_at) < new Date() ? c.ended_at.slice(0, 7) : days[days.length - 1]?.slice(0, 7);
  const running = c.status === 'ACTIVE' && (!c.ended_at || new Date(c.ended_at) > new Date());
  if (!first) return running ? 'loopt nog' : 'nog geen cijfers';
  const a = first, b = running ? new Date().toISOString().slice(0, 7) : lastDay || first;
  const m = (x) => MON[Number(x.slice(5)) - 1];
  const span = a === b ? `${m(a)} ${a.slice(0, 4)}` : a.slice(0, 4) === b.slice(0, 4) ? `${m(a)} – ${m(b)} ${b.slice(0, 4)}` : `${m(a)} ${a.slice(0, 4)} – ${m(b)} ${b.slice(0, 4)}`;
  return `${span} · ${running ? 'loopt nog' : 'afgelopen'}`;
}

function emptyState(text) {
  return `
  <div class="page-head"><h1>Advertenties</h1><p class="sub">Meta-advertenties op Facebook en Instagram</p></div>
  <section class="card empty-ads">
    <h2>Nog geen advertentiecijfers</h2>
    ${text}
  </section>`;
}

// Uitgezet (config.js): wazige vlakken zonder cijfers, met een melding eroverheen.
function binnenkort() {
  const tile = '<div class="kpi-card"><i style="width:55%;height:12px"></i><i class="r" style="width:75%;height:26px"></i><i style="width:85%;height:10px"></i></div>';
  const row = (w) => `<i style="width:${w}%;height:18px;margin-bottom:14px"></i>`;
  return `
  <div class="page-head"><h1>Advertenties</h1><p class="sub">Meta-advertenties op Facebook en Instagram</p></div>
  <div class="soon-page">
    <div class="soon-blur" aria-hidden="true">
      <div class="kpi-grid ads">${tile.repeat(6)}</div>
      <div class="grid2"><div class="card">${[90, 60, 75, 45].map(row).join('')}</div><div class="card">${[70, 85, 55, 80].map(row).join('')}</div></div>
      <div class="card">${[100, 96, 98, 92, 97].map(row).join('')}</div>
    </div>
    <div class="soon-msg" role="status"><h2>Binnenkort: we testen dit nog</h2></div>
  </div>`;
}

export function renderAdvertenties({ data, query, profile }) {
  if (!ADVERTENTIES_AAN) return binnenkort();
  const accounts = (data.adAccounts || []).filter((a) => a.connected && a.has_campaigns !== false);
  const beheer = ['beheer', 'admin'].includes(profile?.role);
  if (!accounts.length) {
    return emptyState(`<p>De cijfers komen hier zodra de Meta-koppeling opnieuw is gemaakt met het recht om advertenties te lezen (<i>ads_read</i>). Dat bewaart ook welke advertentieaccounts er zijn.</p>
      <ol>
        <li>${beheer ? 'Ga naar <a href="#/beheer">Beheer</a>' : 'Een beheerder gaat naar Beheer'} → Koppelingen → <b>Meta – advertenties</b> → Koppelen.</li>
        <li>Log in bij Facebook met het account dat bij de advertentieaccounts kan, en sta alle gevraagde rechten toe.</li>
        <li>Daarna haalt het dashboard elke nacht om 03:45 de advertentiecijfers op. De eerste keer komen ze vanaf januari 2025 mee; met <b>Nu ophalen</b> in Beheer gaat het meteen.</li>
      </ol>
      <p class="small muted">Kosten per conversie werkt alleen met een Meta-pixel of conversiekoppeling op de website. De locatie van een campagne volgt uit het advertentieaccount.</p>`);
  }
  if (!accounts.some((a) => a.last_synced_at)) {
    return emptyState(`<p>${accounts.length === 1 ? 'Het advertentieaccount is' : `${accounts.length} advertentieaccounts zijn`} gekoppeld (${esc(accounts.map((a) => a.name || a.id).join(', '))}), maar de eerste ophaalronde is nog niet klaar.</p>
      <p>${beheer ? 'Start die in <a href="#/beheer">Beheer</a> met <b>Nu ophalen</b>, of wacht op de nachtelijke ronde van 03:45.' : 'De cijfers verschijnen na de nachtelijke ronde van 03:45.'}</p>`);
  }

  // ---------- filters ----------
  const q = new URLSearchParams(query);
  if (!q.get('van') && !q.get('tot')) q.set('periode', 'doorlopend');
  const p = parsePeriode(q, { doorlopend: true });
  const allowed = ORDER.filter((id) => data.allowed.includes(id));
  const acc = ['alle', ...allowed].includes(query.get('acc')) ? query.get('acc') : 'alle';
  const inPeriod = (day) => p.doorlopend || (day.slice(0, 7) >= p.van && day.slice(0, 7) <= p.tot);

  const daily = data.adDaily || [];
  const revAcc = revenueAccounts(daily);
  const byCamp = new Map();
  for (const r of daily) (byCamp.get(r.campaign_id) || byCamp.set(r.campaign_id, []).get(r.campaign_id)).push(r);
  const camps = (data.adCampaigns || []).map((c) => {
    const rows = (byCamp.get(c.id) || []).sort((a, b) => (a.day < b.day ? -1 : 1));
    const inP = rows.filter((r) => inPeriod(r.day));
    const s = (k) => inP.reduce((a, r) => a + (Number(r[k]) || 0), 0);
    const account = accounts.find((a) => a.id === c.account_id);
    return { ...c, rows, active: inP.length > 0, spend: s('spend'), views: s('impressions'), clicks: s('link_clicks'), conv: s('conversions'),
      purchases: s('purchases'), revenue: revAcc.has(c.account_id) ? s('conversion_value') : null,
      pixel: account?.has_pixel === true, when: looptijd(c, rows.map((r) => r.day)) };
  });
  const visible = camps.filter((c) => (acc === 'alle' || c.location_id === acc) && c.active);
  const camp = visible.some((c) => c.id === query.get('camp')) ? query.get('camp') : 'alle';
  const shown = visible.filter((c) => camp === 'alle' || c.id === camp).sort((a, b) => b.spend - a.spend);

  // ---------- zoeken (campagnenaam, locatie of de naam van een advertentie erin) ----------
  const adNames = new Map();
  for (const a of data.adAds || []) if (a.name) (adNames.get(a.campaign_id) || adNames.set(a.campaign_id, []).get(a.campaign_id)).push(a.name);
  const zoekTekst = (c) => [c.name, c.id, c.location_id ? loc(c.location_id).short : 'Onbekend', ...(adNames.get(c.id) || [])].join(' · ');
  const tq = zoekNorm(ui.zoek.campagnes || '').trim();
  // Welke advertentie gaf de treffer, als het niet de campagnenaam zelf was?
  const viaAd = (c, q) => (q && !zoekNorm(c.name).includes(q) ? (adNames.get(c.id) || []).find((n) => zoekNorm(n).includes(q)) : null);

  // ---------- kerncijfers ----------
  const tot = shown.reduce((a, c) => ({ spend: a.spend + c.spend, views: a.views + c.views, clicks: a.clicks + c.clicks, conv: a.conv + c.conv }), { spend: 0, views: 0, clicks: 0, conv: 0 });
  const pixel = accounts.some((a) => a.has_pixel);
  // Opbrengst alleen voor accounts waar de pixel een passend bedrag meestuurt (zie revenueAccounts).
  const withRev = shown.filter((c) => c.revenue !== null);
  const showRev = withRev.length > 0;
  const rev = withRev.reduce((a, c) => ({ value: a.value + c.revenue, spend: a.spend + c.spend }), { value: 0, spend: 0 });
  const revPartial = showRev && withRev.length < shown.length;
  const noRevPurchases = shown.some((c) => c.revenue === null && c.purchases > 0);
  const kpi = (label, value, note) => `<div class="kpi-card"><span class="kpi-label">${esc(label)}</span><span class="kpi-value ads">${esc(value)}</span><span class="kpi-note">${esc(note)}</span></div>`;
  const kpis = [
    kpi('Uitgaven', eur(tot.spend), p.doorlopend ? 'Budget besteed over de hele looptijd' : 'Budget besteed in de gekozen periode'),
    kpi('Betaalde weergaven', nl(tot.views), 'Alleen uit advertenties'),
    kpi('Linkklikken', nl(tot.clicks), 'Naar website of reserveren'),
    kpi('Kosten per klik', tot.clicks ? eur(tot.spend / tot.clicks) : '–', 'Uitgaven ÷ linkklikken'),
    kpi('Conversies', pixel ? nl(tot.conv) : '–', pixel ? 'Via de Meta-pixel' : 'Vereist Meta-pixel'),
    kpi('Kosten per conversie', pixel && tot.conv ? eur(tot.spend / tot.conv) : '–', 'Uitgaven ÷ conversies'),
    ...(showRev ? [
      kpi('Opbrengst aankopen', eur(rev.value), revPartial ? 'Alleen accounts die het bedrag meesturen' : 'Bedrag dat de pixel meestuurt'),
      kpi('Opbrengst per euro', rev.spend ? `€ ${nl(rev.value / rev.spend, 2)}` : '–', 'Opbrengst ÷ uitgaven')
    ] : [])
  ].join('');

  // ---------- organisch tegenover betaald (weergaven per locatie) ----------
  // Zelfde rekenregel als het Data-overzicht (periodKpis): betaald = weergaven uit de
  // advertentiedagcijfers in de maand van vertoning (ad_paid_monthly, Facebook + Instagram),
  // organisch = accounttotaal min dat betaalde deel per maand, minimaal 0.
  // Doorlopend = alle maanden vanaf het begin van de gegevens.
  const splitMonths = p.doorlopend ? monthRange(FIRST_MONTH, currentMonth()) : p.months;
  const splitPeriod = p.doorlopend ? `${shortMonth(FIRST_MONTH)} – ${shortMonth(currentMonth())}` : p.label;
  const splitLocs = acc === 'alle' ? allowed : [acc];
  const split = splitLocs.map((id) => {
    const kp = (bron) => periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, location: id, platform: 'samen', months: splitMonths, bron });
    const o = kp('organisch'), b = kp('advertenties');
    // Alleen maanden waarvan Meta de weergaven van het hele account levert, voor beide delen.
    const ok = o.parts.map((x) => x.views !== null);
    const add = (k) => (k.unsplit ? 0 : k.parts.reduce((a, x, i) => a + (ok[i] ? x.views : 0), 0));
    const org = add(o), paid = add(b);
    const t = org + paid;
    return { id, org, paid, po: t ? (org / t) * 100 : 0, pp: t ? (paid / t) * 100 : 0 };
  });
  const splitHtml = split.map((s) => `<div class="split-row">
      <span class="b">${esc(loc(s.id).short)}</span>
      <div class="split-bar" role="img" aria-label="${esc(loc(s.id).short)}: ${nl(s.org)} organische en ${nl(s.paid)} betaalde weergaven">
        <div class="org" style="width:${s.po.toFixed(1)}%" title="Organisch: ${nl(s.org)}"></div><div class="paid" style="width:${s.pp.toFixed(1)}%" title="Betaald: ${nl(s.paid)}"></div></div>
      <span class="split-n"><span class="org-n">${nl(s.org)}</span> · <span class="paid-n">${nl(s.paid)}</span></span>
    </div>`).join('');

  // ---------- wat leverde een euro op ----------
  const g = (d) => shown.filter((c) => doelOf(c) === d).reduce((a, c) => ({ n: a.n + 1, spend: a.spend + c.spend, clicks: a.clicks + c.clicks, views: a.views + c.views, conv: a.conv + c.conv }), { n: 0, spend: 0, clicks: 0, views: 0, conv: 0 });
  const gv = g('verkeer'), gr = g('reserveren'), gb = g('bekendheid');
  const goals = [
    ['Websitebezoek', gv.n && gv.clicks ? `${eur(gv.spend / gv.clicks)} per klik` : '–', gv.n ? `${gv.n} ${gv.n === 1 ? 'campagne' : 'campagnes'} met doel verkeer` : 'Campagnes met doel verkeer'],
    ['Reserveringen / tickets', gr.n && gr.conv && pixel ? `${eur(gr.spend / gr.conv)} per conversie` : '–', 'Alleen met Meta-pixel of conversiekoppeling'],
    ['Bekendheid', gb.n && gb.views ? `${eur((gb.spend / gb.views) * 1000)} per 1.000 weergaven` : '–', gb.n ? `${gb.n} ${gb.n === 1 ? 'campagne' : 'campagnes'} met doel bereik` : 'Campagnes met doel bereik']
  ].map(([n, v, note]) => `<div class="goal-row"><span class="b">${esc(n)}</span><span class="goal-v">${esc(v)}</span><span class="small muted">${esc(note)}</span></div>`).join('');

  // ---------- campagnes ----------
  const columns = [
    { key: 'name', label: 'Campagne', sort: false, render: (c) => { const ad = viaAd(c, tq);
      return `<div class="b">${esc(c.name || c.id)}</div><div class="tiny muted">${esc(c.when)}</div>${ad ? `<div class="tiny">Advertentie: ${esc(ad)}</div>` : ''}`; } },
    { key: 'location_id', label: 'Locatie', sort: false, cls: 'nowrap', render: (c) => c.location_id
      ? `<span class="locname"><span class="dot" style="background:${LOCATIE_KLEUR[c.location_id].kleur}" aria-hidden="true"></span>${esc(loc(c.location_id).short)}</span>` : '<span class="muted">Onbekend</span>' },
    { key: 'doel', label: 'Doel', sort: false, render: (c) => esc(DOEL_LABEL[doelOf(c)]) },
    { key: 'spend', label: 'Uitgaven', num: true, sort: false, cls: 'nowrap', render: (c) => eur(c.spend) },
    { key: 'views', label: 'Weergaven', num: true, sort: false, render: (c) => nl(c.views) },
    { key: 'clicks', label: 'Linkklikken', num: true, sort: false, render: (c) => nl(c.clicks) },
    { key: 'ctr', label: 'CTR', num: true, sort: false, render: (c) => pctTxt(c.views ? c.clicks / c.views : null) },
    { key: 'cpc', label: 'Kosten per klik', num: true, sort: false, cls: 'nowrap', render: (c) => (c.clicks ? eur(c.spend / c.clicks) : '–') },
    { key: 'conv', label: 'Conversies', num: true, sort: false, render: (c) => (c.pixel ? nl(c.conv) : '–') },
    { key: 'cpa', label: 'Kosten per conversie', num: true, sort: false, cls: 'nowrap', render: (c) => (c.pixel && c.conv ? eur(c.spend / c.conv) : '–') },
    ...(showRev ? [{ key: 'revenue', label: 'Opbrengst', num: true, sort: false, cls: 'nowrap', render: (c) => (c.revenue !== null ? eur(c.revenue) : '–') }] : [])
  ];
  const listed = tq ? shown.filter((c) => zoekNorm(zoekTekst(c)).includes(tq)) : shown;
  const table = Tabel({ id: 'campagnes', columns, rows: listed, pageSize: 0, empty: tq ? 'Geen campagne of advertentie gevonden met deze zoektekst.' : 'Geen campagnes in deze periode.', caption: 'Campagnes', minWidth: 1100 });
  const make = () => ({
    filename: `advertenties ${p.label}.xlsx`,
    melding: `Gedownload: ${listed.length} campagnes (Excel).`,
    sheets: [{ name: 'Campagnes', titel: `Campagnes ${p.label}`, rows: listed.map((c) => ({
      Campagne: c.name, Looptijd: c.when, Locatie: c.location_id ? loc(c.location_id).name : 'Onbekend', Doel: DOEL_LABEL[doelOf(c)],
      Uitgaven: Math.round(c.spend * 100) / 100, Weergaven: c.views, Linkklikken: c.clicks,
      'CTR %': c.views ? Math.round((c.clicks / c.views) * 1000) / 10 : null,
      'Kosten per klik': c.clicks ? Math.round((c.spend / c.clicks) * 100) / 100 : null,
      Conversies: c.pixel ? c.conv : null, 'Kosten per conversie': c.pixel && c.conv ? Math.round((c.spend / c.conv) * 100) / 100 : null,
      ...(showRev ? { Opbrengst: c.revenue !== null ? Math.round(c.revenue * 100) / 100 : null } : {})
    })) }]
  });

  // ---------- keuzes ----------
  const accChip = (id, label) => {
    const on = acc === id;
    const dot = id === 'alle' ? '' : `<span class="dot" style="background:${on ? '#FFFFFF' : LOCATIE_KLEUR[id].kleur}" aria-hidden="true"></span>`;
    return `<button type="button" class="pchip acc${on ? ' on' : ''}" aria-pressed="${on}" data-set="${attr({ acc: id === 'alle' ? null : id, camp: null })}">${dot}${esc(label)}</button>`;
  };
  const accChips = [accChip('alle', 'Alle accounts'), ...allowed.map((id) => accChip(id, loc(id).short))].join('');
  const kq = zoekNorm(ui.zoek['keuze-adsel'] || '').trim();
  const keuze = ZoekKeuze({ id: 'adsel', label: 'Advertentie', key: 'camp', current: camp, reset: 'campagnes',
    open: Boolean(ui.keuze.adsel), query: ui.zoek['keuze-adsel'] || '', placeholder: 'Typ een paar letters van een campagne of advertentie',
    options: [{ value: 'alle', label: `Alle advertenties (${visible.length})`, zoek: 'alle advertenties' },
      ...[...visible].sort((a, b) => b.spend - a.spend).map((c) => {
        const ad = viaAd(c, kq);
        return { value: c.id, label: `${c.name || c.id} · ${c.location_id ? loc(c.location_id).short : 'Onbekend'}`, zoek: zoekTekst(c),
          sub: ad ? `Advertentie: ${ad}` : c.when };
      })] });
  const subtitle = `${acc === 'alle' ? 'Alle advertentieaccounts' : loc(acc).short} · ${p.doorlopend ? 'hele looptijd per advertentie' : p.label} · ${shown.length} ${shown.length === 1 ? 'advertentie' : 'advertenties'} · Meta-advertenties op Facebook en Instagram`;
  const unknown = camps.filter((c) => !c.location_id && c.active).length;

  return `
  <div class="page-head"><h1>Advertenties</h1><p class="sub">${esc(subtitle)}</p></div>

  <section aria-label="Filters" class="filterblock">
    ${PeriodePicker(p, { doorlopend: true })}
    <div class="p-row" style="align-items:start"><span class="p-rowlabel" style="padding-top:7px">Account</span>
      <div class="p-chips" role="group" aria-label="Advertentieaccount" style="gap:8px">${accChips}</div></div>
    <div class="p-row"><label for="adsel" class="p-rowlabel">Advertentie</label>${keuze}</div>
  </section>

  ${pixel ? '' : '<div role="note" class="note">Er is (nog) geen Meta-pixel of conversiekoppeling op de website gevonden. Conversies en kosten per conversie blijven daarom leeg.</div>'}
  ${noRevPurchases ? `<div role="note" class="note">Opbrengst: geen bedrag beschikbaar${showRev ? ' voor een deel van de accounts' : ''}. De pixel meldt de aankopen, maar stuurt (bijna) nooit het bedrag mee. Zodra de website dat wel doet, verschijnt de opbrengst hier vanzelf.</div>` : ''}
  ${unknown ? `<div role="note" class="note">${unknown} ${unknown === 1 ? 'campagne heeft' : 'campagnes hebben'} geen locatie: het advertentieaccount heeft geen locatie, de naam noemt er geen en de gepromote post hoort bij geen bekende pagina. ${unknown === 1 ? 'Die telt' : 'Die tellen'} alleen mee bij “Alle accounts”.</div>` : ''}

  <section aria-label="Kerncijfers advertenties" class="kpi-grid ads${showRev ? ' acht' : ''}">${kpis}</section>
  <p class="small muted" style="margin-top:-12px">${p.doorlopend ? 'Doorlopend: elke advertentie telt over zijn eigen looptijd, zonder vast begin of eind.' : `Alleen de dagen in ${esc(p.label)} tellen mee.`}</p>

  <section class="grid2 start">
    <div class="card">
      <div class="card-head"><h2>Organisch tegenover betaald</h2><span class="small muted">Weergaven per locatie</span></div>
      <div class="legend"><span><span class="sw" style="background:#C8283C"></span>Organisch</span><span><span class="sw" style="background:#F4A27E"></span>Betaald</span></div>
      ${splitHtml}
      <p class="small muted">${esc(splitPeriod)}, Facebook en Instagram samen. Betaald: weergaven uit de advertenties in de maand waarin ze vertoond zijn. Organisch: weergaven van het hele account min dat betaalde deel, per maand en minimaal 0. Dezelfde rekenregel als het Data-overzicht. Bereik is niet op te tellen: iemand kan beide hebben gezien.</p>
    </div>
    <div class="card" style="gap:0">
      <div class="card-head" style="margin-bottom:14px"><h2>Wat leverde een euro op?</h2><span class="small muted">Per doel van de campagne</span></div>
      ${goals}
    </div>
  </section>

  <section class="card flush" aria-labelledby="campagnes">
    <div class="card-top" style="border-bottom:1px solid var(--line)">
      <div class="frow"><h2 id="campagnes" style="font-size:18px;margin-right:auto">Campagnes${tq ? ` <span class="small muted" style="font-weight:400">· ${listed.length} van ${shown.length}</span>` : ''}</h2>
        <div class="searchbox"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B5E7A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>
          <input type="search" data-zoek="campagnes" data-reset="campagnes" value="${esc(ui.zoek.campagnes || '')}" aria-label="Zoeken in campagnes" placeholder="Zoek op campagne, advertentie of locatie"></div>
        ${DownloadKnop({ id: 'advertenties', label: 'Download (Excel)', make })}
      </div></div>
    ${table}
    <p class="small muted" style="padding:14px 22px;margin:0">De locatie van een campagne volgt uit het advertentieaccount.</p>
  </section>`;
}
