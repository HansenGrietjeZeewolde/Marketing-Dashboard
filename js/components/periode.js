// =====================================================================
// PeriodePicker: Deze maand · Vorige maand · Dit kwartaal · Dit jaar · Zelf kiezen…
// (Advertenties heeft vooraan ook "Doorlopend"). De keuze staat in de URL:
// ?van=2026-10&tot=2026-10[&vgl=vorige|jaar|geen][&periode=doorlopend]
// =====================================================================
import { esc, attr } from './opmaak.js';
import { ui } from './staat.js';

export const FIRST_MONTH = '2025-01';
export const MON = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const MAAND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

const idx = (m) => { const [y, mo] = m.split('-').map(Number); return y * 12 + mo - 1; };
const fromIdx = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
export const addMonths = (m, n) => fromIdx(idx(m) + n);
export const monthCount = (a, b) => idx(b) - idx(a) + 1;
export function monthRange(a, b) { const out = []; for (let i = idx(a); i <= idx(b); i++) out.push(fromIdx(i)); return out; }
export const shortMonth = (m) => `${MON[idx(m) % 12]} ${m.slice(0, 4)}`;

export function currentMonth() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
}

// "okt 2026", "okt – dec 2026", "nov 2025 – jan 2026"
export function periodLabel(a, b) {
  if (a === b) return shortMonth(a);
  if (a.slice(0, 4) === b.slice(0, 4)) return `${MON[idx(a) % 12]} – ${MON[idx(b) % 12]} ${b.slice(0, 4)}`;
  return `${shortMonth(a)} – ${shortMonth(b)}`;
}

export function presets(now = currentMonth()) {
  const q = Math.floor((idx(now) % 12) / 3) * 3;
  return [
    { id: 'deze', label: 'Deze maand', van: now, tot: now },
    { id: 'vorige', label: 'Vorige maand', van: addMonths(now, -1), tot: addMonths(now, -1) },
    { id: 'kwartaal', label: 'Dit kwartaal', van: `${now.slice(0, 4)}-${String(q + 1).padStart(2, '0')}`, tot: now },
    { id: 'jaar', label: 'Dit jaar', van: `${now.slice(0, 4)}-01`, tot: now }
  ];
}

const valid = (m, now) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '') && m >= FIRST_MONTH && m <= now;

// Leest de periode uit de URL. Standaard: vorige maand, vergeleken met de periode ervoor.
export function parsePeriode(query, { compare = false, doorlopend = false, now = currentMonth() } = {}) {
  if (doorlopend && query.get('periode') === 'doorlopend') return { doorlopend: true, label: 'Doorlopend', preset: 'doorlopend', cmpOn: false };
  const def = presets(now)[1];
  let van = valid(query.get('van'), now) ? query.get('van') : null;
  let tot = valid(query.get('tot'), now) ? query.get('tot') : null;
  if (!van && !tot) { van = def.van; tot = def.tot; }
  van = van || tot; tot = tot || van;
  if (van > tot) [van, tot] = [tot, van];
  const len = monthCount(van, tot);
  const vgl = compare ? (['vorige', 'jaar', 'geen'].includes(query.get('vgl')) ? query.get('vgl') : 'vorige') : 'geen';
  const cvan = vgl === 'jaar' ? addMonths(van, -12) : addMonths(van, -len);
  const ctot = vgl === 'jaar' ? addMonths(tot, -12) : addMonths(van, -1);
  const preset = presets(now).find((p) => p.van === van && p.tot === tot)?.id || 'eigen';
  return {
    van, tot, months: monthRange(van, tot), label: periodLabel(van, tot), preset,
    vgl, cmpOn: vgl !== 'geen', cvan, ctot, cmonths: monthRange(cvan, ctot), cmpLabel: periodLabel(cvan, ctot)
  };
}

// Een chip (pil) voor de periode- en vergelijkingskeuzes.
const chip = (label, on, set, { cmp = false, extra = '' } = {}) =>
  `<button type="button" class="pchip${on ? (cmp ? ' on-cmp' : ' on') : ''}" aria-pressed="${on}" data-set="${attr(set)}" data-sluit="1" ${extra}>${esc(label)}</button>`;

export function PeriodePicker(p, { compare = false, doorlopend = false, now = currentMonth() } = {}) {
  const st = ui.periode;
  const preset = st.open ? 'eigen' : p.preset;
  const chips = [
    ...(doorlopend ? [chip('Doorlopend', preset === 'doorlopend', { periode: 'doorlopend', van: null, tot: null })] : []),
    ...presets(now).map((x) => chip(x.label, preset === x.id, { van: x.van, tot: x.tot, periode: null })),
    `<button type="button" class="pchip${preset === 'eigen' ? ' on' : ''}" aria-pressed="${preset === 'eigen'}" aria-expanded="${st.open}" data-periode="open">Zelf kiezen…</button>`
  ].join('');
  const summary = p.doorlopend
    ? '<span class="p-label">Hele looptijd per advertentie</span>'
    : `<span class="p-label"><span class="sw main" aria-hidden="true"></span>${esc(p.label)}</span>${compare && p.cmpOn ? `<span class="p-cmp">vergeleken met ${esc(p.cmpLabel)}</span>` : ''}`;

  let bar = '';
  if (st.open) {
    const last = `${now.slice(0, 4)}-12`;
    const all = monthRange(FIRST_MONTH, last);
    const inMain = (m) => !p.doorlopend && m >= p.van && m <= p.tot;
    const inCmp = (m) => compare && p.cmpOn && m >= p.cvan && m <= p.ctot;
    const years = [...new Set(all.map((m) => m.slice(0, 4)))];
    const cols = `grid-template-columns: repeat(${all.length}, minmax(0, 1fr))`;
    const months = all.map((m) => {
      const dis = m > now;
      const cls = dis ? 'dis' : inMain(m) ? 'main' : inCmp(m) ? 'cmp' : '';
      return `<button type="button" class="pmonth ${cls}" ${dis ? 'disabled' : ''} aria-label="${esc(shortMonth(m))}" aria-pressed="${inMain(m)}" data-periode="maand" data-maand="${m}">${MON[idx(m) % 12]}</button>`;
    }).join('');
    const cmpRow = compare ? `<div class="p-row"><span class="p-rowlabel">Vergelijken met</span><div class="p-chips" role="group" aria-label="Vergelijken met">
        ${[['vorige', 'Periode ervoor'], ['jaar', 'Zelfde periode vorig jaar'], ['geen', 'Niet vergelijken']].map(([id, l]) => chip(l, p.vgl === id, { vgl: id }, { cmp: true }).replace(' data-sluit="1"', '')).join('')}
        ${p.cmpOn ? `<span class="p-label"><span class="sw cmp" aria-hidden="true"></span>${esc(p.cmpLabel)}</span>` : ''}</div></div>` : '';
    bar = `<div class="p-bar">
      <div class="p-bar-head"><span class="p-bar-title">Zelf een periode kiezen</span><button type="button" class="btn-accent" data-periode="klaar">Klaar</button></div>
      <span class="small muted" role="status">${st.pending ? 'Klik nu de eindmaand (of dezelfde maand voor één maand).' : `Klik een beginmaand en daarna een eindmaand.${compare ? ' De vergelijking kleurt er vanzelf naast.' : ''}`}</span>
      <div class="p-years" style="${cols}">${years.map((y) => `<span style="grid-column: span 12">${y}</span>`).join('')}</div>
      <div class="p-months" style="${cols}">${months}</div>
      ${cmpRow}
    </div>`;
  }
  return `<div class="p-row"><span class="p-rowlabel">Periode</span>
      <div class="p-chips" role="group" aria-label="Periode">${chips}${summary}</div></div>${bar}`;
}
