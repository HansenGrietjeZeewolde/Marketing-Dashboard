// KpiKaart: label, groot getal, vergelijkingsperiode met verschil, toelichting.
import { esc, badge } from './opmaak.js';

export function KpiKaart({ label, value, cmpLabel = '', cmpValue = '', delta = { text: '', dir: 'none' }, note = '' }) {
  return `<div class="kpi-card">
    <span class="kpi-label">${esc(label)}</span>
    <span class="kpi-value">${esc(value)}</span>
    ${cmpLabel ? `<div class="kpi-cmp"><span><span class="sw cmp" aria-hidden="true"></span>${esc(cmpLabel)}: ${esc(cmpValue)}</span>${badge(delta)}</div>` : ''}
    ${note ? `<span class="kpi-note">${esc(note)}</span>` : ''}
  </div>`;
}
