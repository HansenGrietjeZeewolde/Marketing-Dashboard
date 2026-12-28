// KpiKaart: label, groot getal, vergelijkingsperiode met verschil, toelichting.
// cmpScope + cmpNow: gaat de vergelijking maar over een deel ("alleen Instagram"), dan staat het
// getal van nu over dat deel erbij, zodat de twee getallen en het percentage op elkaar aansluiten.
// extra: html tussen het getal en de vergelijking (LopendeBalk). start: kleine regel met de begindatum.
import { esc, nl, badge } from './opmaak.js';

export function KpiKaart({ label, value, cmpLabel = '', cmpValue = '', cmpScope = '', cmpNow = '', nowLabel = '', delta = { text: '', dir: 'none' }, note = '', extra = '', start = '' }) {
  return `<div class="kpi-card">
    <span class="kpi-label">${esc(label)}</span>
    <span class="kpi-value">${esc(value)}</span>
    ${extra}
    ${cmpLabel ? `<div class="kpi-cmp">${cmpScope ? `<span class="kpi-scope">${esc(cmpScope.charAt(0).toUpperCase() + cmpScope.slice(1))}</span><span class="full"><span class="sw main" aria-hidden="true"></span>${esc(nowLabel)}: ${esc(cmpNow)}</span>` : ''}
      <span><span class="sw cmp" aria-hidden="true"></span>${esc(cmpLabel)}: ${esc(cmpValue)}</span>${badge(delta)}</div>` : ''}
    ${note ? `<span class="kpi-note">${esc(note)}</span>` : ''}
    ${start ? `<span class="kpi-start">${esc(start)}</span>` : ''}
  </div>`;
}

// Lopende maand: gevulde balk (nu) met daarboven een doorzichtig deel (verwacht bij dit tempo).
export function LopendeBalk({ now, expected, until }) {
  const H = 84, h = Math.max(3, Math.min(H, (now / Math.max(expected, 1)) * H));
  return `<div class="loop" role="img" aria-label="Nu ${esc(nl(now))}, verwacht bij dit tempo ${esc(nl(expected))}">
    <div class="loop-bar" style="height:${H}px"><div class="loop-rest" style="height:${(H - h).toFixed(1)}px"></div><div class="loop-now" style="height:${h.toFixed(1)}px"></div></div>
    <div class="loop-t"><span><b>${esc(nl(expected))}</b><br>verwacht bij dit tempo</span><span><b>${esc(nl(now))}</b><br>nu, t/m ${esc(until)}</span></div></div>`;
}
