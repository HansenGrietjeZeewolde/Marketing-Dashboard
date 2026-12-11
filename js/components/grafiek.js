// Staafgrafiek (HTML-raster, zoals in het ontwerp) en Lijngrafiek (SVG).
import { esc, nl } from './opmaak.js';

// bars: [{ value, color, name (onder de staaf), title (precieze getal bij aanwijzen) }]
// groups: [{ label, span }] — bijvoorbeeld jaartallen onder de maanden.
// Geen getallen boven de staven: links een as met 3 à 4 lichte hulplijnen en korte
// getallen; het precieze getal verschijnt bij aanwijzen (muis, tik of tab).
export function Staafgrafiek({ bars, groups = [], height = 200, ariaLabel }) {
  const yt = ticks(0, Math.max(1, ...bars.map((b) => b.value || 0)), 3);
  const top = yt[yt.length - 1];
  const cols = `grid-template-columns: repeat(${bars.length}, minmax(0, 1fr))`;
  const inner = height - 12;
  const grid = yt.map((v) => `<span class="bars-tick" style="bottom:${((v / top) * inner).toFixed(1)}px"><span>${esc(kort(v))}</span></span>`).join('');
  return `<div class="bars-wrap" role="group" aria-label="${esc(ariaLabel)}">
    <div class="bars-main">
      <div class="bars-grid" style="height:${height}px" aria-hidden="true">${grid}</div>
      <div class="bars" style="${cols}; height:${height}px">
        ${bars.map((b) => {
          const h = b.value ? Math.max(3, (b.value / top) * inner) : 0;
          return `<div class="bar-col" tabindex="0" aria-label="${esc(b.title || '')}">
          <span class="bar-tip" style="bottom:${(h + 6).toFixed(1)}px" aria-hidden="true">${esc(b.title || '')}</span>
          <div class="bar-fill" style="height:${h.toFixed(1)}px;background:${b.color}"></div></div>`;
        }).join('')}
      </div>
      <div class="bars-x" style="${cols}" aria-hidden="true">${bars.map((b) => `<span>${esc(b.name || '')}</span>`).join('')}</div>
      ${groups.length ? `<div class="bars-x groups" style="${cols}" aria-hidden="true">${groups.map((g) => `<span style="grid-column: span ${g.span}">${esc(g.label)}</span>`).join('')}</div>` : ''}
    </div></div>`;
}

// Mooie verdeling van de y-as.
function ticks(min, max, n = 4) {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = [];
  for (let i = 0; lo + i * step <= hi + step / 2; i++) out.push(Number((lo + i * step).toFixed(6)));
  return out;
}
export const kort = (v) => Math.abs(v) >= 1e6 ? `${nl(v / 1e6, v % 1e6 ? 1 : 0)} mln` : Math.abs(v) >= 1e3 ? `${nl(v / 1e3, v % 1e3 ? 1 : 0)}k` : nl(v);

// series: [{ name, color, dash (stippellijn), values: [getal | null] }]; xLabels: tekst per punt.
// pointLabels: getallen bij de punten (bijv. in het Mini-overzicht).
export function Lijngrafiek({ series, xLabels, ariaLabel, pointLabels = false, format = kort, zeroBased = false }) {
  const W = 610, H = 236, L = 44, R = 600, T = 20, B = 200;
  const vals = series.flatMap((s) => s.values).filter((v) => v !== null && v !== undefined);
  if (!vals.length) return `<div class="empty">Nog geen gegevens voor deze grafiek.</div>`;
  const yt = ticks(zeroBased ? 0 : Math.min(...vals), Math.max(...vals));
  const y0 = yt[0], y1 = yt[yt.length - 1];
  const n = xLabels.length;
  const x = (i) => n === 1 ? (L + R) / 2 : L + 10 + (i * (R - L - 20)) / (n - 1);
  const y = (v) => B - ((v - y0) / (y1 - y0 || 1)) * (B - T);
  const grid = yt.map((v) => `<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${R}" y2="${y(v).toFixed(1)}" stroke="#EEE8F5"></line><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#6B5E7A">${esc(kort(v))}</text>`).join('');
  const lines = series.map((s) => {
    const pts = s.values.map((v, i) => (v === null || v === undefined) ? null : [x(i), y(v), v]).filter(Boolean);
    if (!pts.length) return '';
    const last = pts[pts.length - 1];
    return `<polyline points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="6 4"' : ''}></polyline>
      ${pts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="${s.color}"><title>${esc(s.name)}: ${esc(nl(p[2]))}</title></circle>`).join('')}
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="5" fill="${s.color}"></circle>
      ${pointLabels ? pts.map((p) => `<text x="${p[0].toFixed(1)}" y="${(p[1] - 10).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#2B1E3F">${esc(format(p[2]))}</text>`).join('') : ''}`;
  }).join('');
  const xs = xLabels.map((l, i) => `<text x="${x(i).toFixed(1)}" y="226" text-anchor="middle" font-size="11" fill="#6B5E7A">${esc(l)}</text>`).join('');
  return `<svg class="linechart" role="img" aria-label="${esc(ariaLabel)}" viewBox="0 0 ${W} ${H}">${grid}${lines}${xs}</svg>`;
}
