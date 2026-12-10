// Opmaak-hulpjes voor de onderdelen: escapen en Nederlandse getallen.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const attr = (obj) => esc(JSON.stringify(obj));
export const nl = (n, d = 0) => (n === null || n === undefined || Number.isNaN(n)) ? '–' : Number(n).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x)) ? '–' : `${nl(x * 100, d)}%`;
const sign = (x) => (x >= 0 ? '+' : '−');

// Verschil als badge-gegevens: { text, dir: 'up' | 'down' | 'none' }
export function deltaPct(cur, prev, d = 1) {
  if (cur === null || cur === undefined || !prev) return { text: '', dir: 'none' };
  const x = (cur - prev) / prev;
  return { text: `${sign(x)}${nl(Math.abs(x) * 100, d)}%`, dir: x >= 0 ? 'up' : 'down' };
}
export function deltaAbs(cur, prev) {
  if (cur === null || cur === undefined || prev === null || prev === undefined) return { text: '', dir: 'none' };
  const x = cur - prev;
  return { text: `${sign(x)}${nl(Math.abs(x))}`, dir: x >= 0 ? 'up' : 'down' };
}
export function deltaPt(cur, prev) {
  if (cur === null || cur === undefined || prev === null || prev === undefined) return { text: '', dir: 'none' };
  const x = (cur - prev) * 100;
  return { text: `${sign(x)}${nl(Math.abs(x), 2)} pt`, dir: x >= 0 ? 'up' : 'down' };
}
export const badge = (d) => d.text ? `<span class="delta ${d.dir}">${esc(d.text)}</span>` : '';
