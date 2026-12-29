// =====================================================================
// Jaren en maanden kiezen (Data-overzicht en Posts). De keuze staat in de URL:
//   ?j=2025,2026   een of meer jaren; "alle" = alle jaren
//   &m=11          een maand (1 t/m 12) binnen die jaren
// =====================================================================
import { attr } from './opmaak.js';
import { MON, MAAND } from './periode.js';

// standaard: wat er geldt als ?j ontbreekt ("alle" of een jaartal).
export function parseJaren(query, { eerste, laatste, standaard = 'alle' }) {
  const raw = query.get('j') || String(standaard);
  const jaren = raw === 'alle' ? [] : [...new Set(raw.split(',').map(Number))].filter((y) => Number.isInteger(y) && y >= eerste && y <= laatste).sort((a, b) => a - b);
  const m = Number(query.get('m'));
  return { jaren, maand: jaren.length && Number.isInteger(m) && m >= 1 && m <= 12 ? m - 1 : null };
}
const opsomming = (jaren) => jaren.join(', ').replace(/, (\d+)$/, ' en $1');
// "alle jaren", "2025 en 2026", "november 2026"
export const periodeTekst = ({ jaren, maand }, kort = false) => (!jaren.length ? 'alle jaren' : `${maand === null ? '' : `${(kort ? MON : MAAND)[maand]} `}${opsomming(jaren)}`);

const chip = (label, on, set, reset, cls = '', uit = false) => `<button type="button"${uit ? ' disabled' : ''} class="jchip${on ? ' on' : ''}${cls}" aria-pressed="${on}" data-set="${attr(set)}"${reset ? ` data-reset="${reset}"` : ''}>${label}</button>`;

export function JarenRij({ keuze, eerste, laatste, reset = '' }) {
  const { jaren } = keuze;
  const url = (list) => (list.length ? list.join(',') : 'alle');
  const zonderMaand = { m: null, v: null };
  const knop = (y) => {
    const on = jaren.includes(y), next = on ? jaren.filter((x) => x !== y) : [...jaren, y].sort((a, b) => a - b);
    return chip(String(y), on, { j: url(next), ...(next.length ? {} : zonderMaand), ...(next.length > 1 ? { v: null } : {}) }, reset);
  };
  return `<div class="jrow" role="group" aria-label="Jaar kiezen">${chip('Alle jaren', !jaren.length, { j: 'alle', ...zonderMaand }, reset)}${
    Array.from({ length: laatste - eerste + 1 }, (_, i) => knop(eerste + i)).join('')}</div>`;
}
// tot: { jaar, maand } van nu; in alleen dat jaar zijn latere maanden niet te kiezen.
export function MaandenRij({ keuze, tot, reset = '', rechts = '' }) {
  if (!keuze.jaren.length) return '';
  const zet = (m) => ({ m: m === null ? null : m + 1, ...(m === null ? { v: null } : {}) });
  return `<div class="mrow"><div class="jrow" role="group" aria-label="Maand kiezen">${[null, ...MON.keys()].map((m) =>
    chip(m === null ? 'Heel jaar' : MON[m], keuze.maand === m, zet(m), reset, ' klein', m !== null && keuze.jaren.every((y) => y === tot.jaar) && m > tot.maand)).join('')}</div>${rechts}</div>`;
}
