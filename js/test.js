// Testpagina voor de gedeelde onderdelen (stap 2). Voorbeelddata, geen login,
// geen verbinding met Supabase. De periode en filters staan in de URL.
import { bindComponents, readHash, ui } from './components/staat.js';
import { parsePeriode, PeriodePicker, MON, monthRange, FIRST_MONTH, currentMonth, shortMonth } from './components/periode.js';
import { LocatieChips, Segment } from './components/keuze.js';
import { KpiKaart } from './components/kpi.js';
import { Tabel } from './components/tabel.js';
import { Staafgrafiek, Lijngrafiek } from './components/grafiek.js';
import { DownloadKnop } from './components/download.js';
import { esc, nl, deltaPct } from './components/opmaak.js';

const app = document.getElementById('app');
const LOCS = [{ id: 'hg', short: 'Hans & Grietje' }, { id: 'kbb', short: 'Kabouterbos' }, { id: 'bb', short: 'Betovering' }, { id: 'hbvp', short: 'Heksenblotevoetenpad' }];
const rand = (i) => Math.abs(Math.sin(i * 9301 + 49297)) ;
const ROWS = Array.from({ length: 40 }, (_, i) => ({ nr: i + 1, locatie: LOCS[i % 4].short, soort: ['Reel', 'Foto', 'Carrousel'][i % 3], bereik: Math.round(rand(i) * 20000), weergaven: Math.round(rand(i + 7) * 40000) }));

function render() {
  const { parts, query } = readHash();
  const plaats = parts[1] || 'alle';
  const p = parsePeriode(query, { compare: true });
  const pa = parsePeriode(query, { doorlopend: true });
  const platform = query.get('p') || 'samen';
  const now = currentMonth();
  const months = monthRange(FIRST_MONTH, now);
  const reach = months.map((m, i) => Math.round(100000 + rand(i) * 400000));
  const inMain = (m) => m >= p.van && m <= p.tot, inCmp = (m) => p.cmpOn && m >= p.cvan && m <= p.ctot;
  const rows = ROWS.filter((r) => plaats === 'alle' || r.locatie === LOCS.find((l) => l.id === plaats)?.short);
  app.innerHTML = `<div class="wrap">
    <h1 class="page-title">Testpagina onderdelen</h1>
    <p class="small muted">Voorbeelddata. Alles wat je kiest, staat in de URL: <code>${esc(location.hash || '(leeg)')}</code></p>

    <section class="filterblock"><h2>PeriodePicker met vergelijking (Data-overzicht)</h2>${PeriodePicker(p, { compare: true })}
      <p class="small">Gekozen: <b>${esc(p.van)} t/m ${esc(p.tot)}</b> (${p.months.length} maanden) · vergelijking: ${p.cmpOn ? `<b>${esc(p.cvan)} t/m ${esc(p.ctot)}</b>` : 'geen'}</p></section>
    <section class="filterblock"><h2>PeriodePicker zonder vergelijking (Posts)</h2>${PeriodePicker(parsePeriode(query), {})}</section>
    <section class="filterblock"><h2>PeriodePicker met Doorlopend (Advertenties)</h2>${PeriodePicker(pa, { doorlopend: true })}</section>

    <section class="filterblock"><h2>LocatieChips en Segment</h2>
      ${LocatieChips({ locations: LOCS, current: plaats })}
      <div class="frow">${Segment({ label: 'Platform', key: 'p', options: [['samen', 'Beide'], ['facebook', 'Facebook'], ['instagram', 'Instagram']], current: platform })}
      <span class="spacer"></span>${DownloadKnop({ id: 'test', make: () => ({ filename: 'test-selectie.xlsx', melding: `Gedownload: ${rows.length} rijen (Excel).`, sheets: [{ name: 'Selectie', rows }] }) })}</div>
      <p class="small">Locatie: <b>${esc(plaats)}</b> · platform: <b>${esc(platform)}</b> · de download bevat precies de ${rows.length} rijen van de tabel hieronder.</p></section>

    <section class="kpi-grid">
      ${KpiKaart({ label: 'Bereik', value: nl(195118), cmpLabel: p.cmpLabel, cmpValue: nl(191957), delta: deltaPct(195118, 191957), note: 'Opgeteld per post' })}
      ${KpiKaart({ label: 'Weergaven', value: nl(263943), cmpLabel: p.cmpLabel, cmpValue: nl(290000), delta: deltaPct(263943, 290000), note: '61 posts' })}
      ${KpiKaart({ label: 'Zonder vergelijking', value: '–', note: 'Toelichting' })}
    </section>

    <section class="grid2">
      <div class="card"><div class="card-head"><h2>Staafgrafiek</h2></div>
        ${Staafgrafiek({ ariaLabel: 'Voorbeeld', bars: months.map((m, i) => ({ value: reach[i], color: inMain(m) ? '#C8283C' : inCmp(m) ? '#F4A27E' : '#D8D0E6', label: inMain(m) || inCmp(m) ? Math.round(reach[i] / 1000) + 'k' : '', name: MON[+m.slice(5) - 1][0], title: `${shortMonth(m)}: ${nl(reach[i])}` })),
          groups: [...new Set(months.map((m) => m.slice(0, 4)))].map((y) => ({ label: y, span: months.filter((m) => m.startsWith(y)).length })) })}</div>
      <div class="card"><div class="card-head"><h2>Lijngrafiek (met getallen bij de punten)</h2></div>
        ${Lijngrafiek({ ariaLabel: 'Voorbeeld', xLabels: MON, pointLabels: true, series: [{ name: '2025', color: '#F4A27E', values: MON.map((_, i) => 90000 + i * 700) }, { name: '2026', color: '#C8283C', values: MON.map((_, i) => (i < 11 ? 98000 + i * 600 : null)) }] })}</div>
    </section>

    <section class="card"><div class="card-head"><h2>Tabel: sorteren en bladeren per 12</h2></div>
      ${Tabel({ id: 'test', rows, defaultSort: { key: 'bereik', dir: 'desc' }, columns: [
        { key: 'nr', label: 'Nr', num: true }, { key: 'locatie', label: 'Locatie' }, { key: 'soort', label: 'Soort' },
        { key: 'bereik', label: 'Bereik', num: true, render: (r) => nl(r.bereik) }, { key: 'weergaven', label: 'Weergaven', num: true, render: (r) => nl(r.weergaven) }] })}
    </section>
  </div>`;
}

bindComponents(app, render);
window.addEventListener('hashchange', render);
render();
void ui;
