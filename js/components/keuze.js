// Keuzeknoppen: LocatieChips en Segment.
import { esc, attr } from './opmaak.js';

// Locaties met hun kleur en de tekstkleur die op die kleur leesbaar is.
export const LOCATIE_KLEUR = {
  hg: { kleur: '#E41C2D', tekst: '#FFFFFF' },
  kbb: { kleur: '#D99A1F', tekst: '#2B1E3F' },
  hbvp: { kleur: '#3F7A46', tekst: '#FFFFFF' },
  bb: { kleur: '#6B4596', tekst: '#FFFFFF' }
};

// locations: [{ id, short }]; current: 'alle' of een id. key: URL-parameter
// (standaard de locatie in het pad, "@plaats"). allLabel: tekst voor alles.
export function LocatieChips({ locations, current, key = '@plaats', allLabel = 'Alle locaties', reset = '' }) {
  const btn = (id, label) => {
    const on = current === id;
    const k = LOCATIE_KLEUR[id];
    const style = k ? (on ? `border-color:${k.kleur};background:${k.kleur};color:${k.tekst}` : `border-color:${k.kleur}`) : '';
    const dot = k ? `<span class="dot" style="background:${on ? k.tekst : k.kleur}" aria-hidden="true"></span>` : '';
    return `<button type="button" class="lchip${on && !k ? ' on' : ''}" style="${style}" aria-pressed="${on}" data-set="${attr({ [key]: id })}"${reset ? ` data-reset="${esc(reset)}"` : ''}>${dot}${esc(label)}</button>`;
  };
  return `<div class="lchips" role="group" aria-label="Locatie">
    ${locations.length > 1 ? btn('alle', allLabel) : ''}${locations.map((l) => btn(l.id, l.short)).join('')}</div>`;
}

// options: [[waarde, label], …]
export function Segment({ label, key, options, current, reset = '' }) {
  return `<div class="segment" role="group" aria-label="${esc(label)}">${options.map(([v, l]) =>
    `<button type="button" aria-pressed="${current === v}" data-set="${attr({ [key]: v })}"${reset ? ` data-reset="${esc(reset)}"` : ''}>${esc(l)}</button>`).join('')}</div>`;
}
