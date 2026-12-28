// Keuzeknoppen: LocatieChips en Segment.
import { esc, attr } from './opmaak.js';

// Locaties met hun kleur, de tekstkleur die op die kleur leesbaar is, en een iets
// donkerdere tint voor tekst in de locatiekleur op een lichte ondergrond (contrast ≥ 4,5).
export const LOCATIE_KLEUR = {
  hg: { kleur: '#E41C2D', tekst: '#FFFFFF', opLicht: '#C4101F' },
  kbb: { kleur: '#D99A1F', tekst: '#2B1E3F', opLicht: '#8A5C07' },
  hbvp: { kleur: '#3F7A46', tekst: '#FFFFFF', opLicht: '#356B3C' },
  bb: { kleur: '#6B4596', tekst: '#FFFFFF', opLicht: '#6B4596' }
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

// options: [[waarde, label, uit], …]; uit = tekst ("binnenkort"): uitgegrijsd en niet te kiezen.
export function Segment({ label, key, options, current, reset = '' }) {
  return `<div class="segment" role="group" aria-label="${esc(label)}">${options.map(([v, l, uit]) => uit
    ? `<button type="button" disabled>${esc(l)} <span class="soon">${esc(uit)}</span></button>`
    : `<button type="button" aria-pressed="${current === v}" data-set="${attr({ [key]: v })}"${reset ? ` data-reset="${esc(reset)}"` : ''}>${esc(l)}</button>`).join('')}</div>`;
}

// Meerdere locaties tegelijk (Posts). selected: lijst ids; leeg of alles = "Alle locaties".
// Klik op een locatie terwijl alles aan staat: alleen die. Anders aan/uit; niets over = alles.
export function LocatieMulti({ locations, selected, key = 'loc', reset = '' }) {
  const ids = locations.map((l) => l.id);
  const sel = ids.filter((id) => selected.includes(id));
  const allOn = !sel.length || sel.length === ids.length;
  const val = (list) => (list.length && list.length < ids.length ? list.join(',') : null);
  const r = reset ? ` data-reset="${esc(reset)}"` : '';
  const allBtn = `<button type="button" class="lchip${allOn ? ' on' : ''}" aria-pressed="${allOn}" data-set="${attr({ [key]: null, '@plaats': 'alle' })}"${r}>Alle locaties</button>`;
  const btns = locations.map((l) => {
    const on = !allOn && sel.includes(l.id);
    const k = LOCATIE_KLEUR[l.id];
    const next = allOn ? [l.id] : on ? sel.filter((x) => x !== l.id) : [...sel, l.id];
    const style = on ? `border-color:${k.kleur};background:${k.kleur};color:${k.tekst}` : `border-color:${k.kleur}`;
    return `<button type="button" class="lchip" style="${style}" aria-pressed="${on}" data-set="${attr({ [key]: val(next), '@plaats': 'alle' })}"${r}><span class="dot" style="background:${on ? k.tekst : k.kleur}" aria-hidden="true"></span>${esc(l.short)}</button>`;
  }).join('');
  return `<div class="lchips" role="group" aria-label="Locatie">${locations.length > 1 ? allBtn : ''}${btns}</div>`;
}

// Keuzelijst met zoeken: knop met de huidige keuze; na openklikken een zoekveld en de
// lijst. Typen filtert, Enter kiest de eerste, Esc sluit, pijltjes lopen door de lijst.
// De keuze komt in de URL onder `key` ("alle" = weg); open/dicht en de zoektekst staan in ui.
// options: [{ value, label, sub (extra regel), zoek (doorzoekbare tekst) }]
export const zoekNorm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function ZoekKeuze({ id, label, key, options, current, open, query = '', placeholder = 'Typ om te zoeken', reset = '' }) {
  const cur = options.find((o) => o.value === current) || options[0];
  const q = zoekNorm(query).trim();
  const hits = q ? options.filter((o) => zoekNorm(o.zoek ?? o.label).includes(q)) : options;
  const r = reset ? ` data-reset="${esc(reset)}"` : '';
  const list = hits.length ? hits.map((o) => `<li role="none"><button type="button" role="option" class="zk-opt${o.value === cur.value ? ' on' : ''}" aria-selected="${o.value === cur.value}"
      data-set="${attr({ [key]: o.value === 'alle' ? null : o.value })}" data-keuze-dicht="${esc(id)}"${r}>
      <span class="zk-l">${esc(o.label)}</span>${o.sub ? `<span class="zk-s">${esc(o.sub)}</span>` : ''}</button></li>`).join('')
    : '<li class="zk-none">Niets gevonden</li>';
  return `<div class="zk${open ? ' open' : ''}" data-zk="${esc(id)}">
    <button type="button" class="adsel zk-btn" id="${esc(id)}" aria-haspopup="listbox" aria-expanded="${open}" data-keuze="${esc(id)}" aria-label="${esc(label)}: ${esc(cur.label)}">
      <span class="zk-cur">${esc(cur.label)}</span><span class="zk-chev" aria-hidden="true">▾</span></button>
    ${open ? `<div class="zk-pop">
      <input type="search" class="zk-in" data-zoek="keuze-${esc(id)}" value="${esc(query)}" placeholder="${esc(placeholder)}" aria-label="Zoeken in ${esc(label)}" autocomplete="off">
      <ul role="listbox" aria-label="${esc(label)}">${list}</ul>
      <p class="zk-n" role="status">${q ? `${hits.length} van ${options.length}` : `${options.length} keuzes`}</p></div>` : ''}
  </div>`;
}
