// Tabel: sorteren op kolom (klik op de kop) en bladeren per 12.
// columns: [{ key, label, num?, links? (getal of datum, toch links uitgelijnd), render?(row) → html, sortValue?(row) }]
// Waarden zonder render worden geëscaped; render moet zelf escapen.
import { esc } from './opmaak.js';
import { ui } from './staat.js';

export function sortRows(rows, columns, state) {
  if (!state?.key) return rows;
  const col = columns.find((c) => c.key === state.key);
  if (!col) return rows;
  const val = col.sortValue || ((r) => r[col.key]);
  const dir = state.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'nl')) * dir;
  });
}

export function Tabel({ id, columns, rows, pageSize = 12, defaultSort = null, empty = 'Geen rijen.', caption = '', footer = '', noun = '', minWidth = 0 }) {
  const st = (ui.tabel[id] ??= { key: defaultSort?.key || null, dir: defaultSort?.dir || 'desc', page: 0 });
  const sorted = sortRows(rows, columns, st);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  if (st.page >= pages) st.page = pages - 1;
  const shown = pageSize ? sorted.slice(st.page * pageSize, (st.page + 1) * pageSize) : sorted;
  const th = columns.map((c) => {
    const active = st.key === c.key;
    const ariaSort = active ? (st.dir === 'asc' ? 'ascending' : 'descending') : 'none';
    const arrow = active ? (st.dir === 'asc' ? '↑' : '↓') : '';
    if (c.sort === false) return `<th class="${c.num ? 'r' : ''}"><span class="th-plain">${esc(c.label)}</span></th>`;
    return `<th class="${c.num && !c.links ? 'r' : ''}" aria-sort="${ariaSort}"><button type="button" class="th-sort" data-tabel="${esc(id)}" data-sort="${esc(c.key)}" data-num="${c.num ? 1 : 0}">${esc(c.label)}<span class="arrow" aria-hidden="true">${arrow}</span></button></th>`;
  }).join('');
  const body = shown.length ? shown.map((r) => `<tr>${columns.map((c) =>
    `<td class="${c.num && !c.links ? 'r' : ''}${c.cls ? ' ' + c.cls : ''}">${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${columns.length}" class="muted">${esc(empty)}</td></tr>`;
  const from = sorted.length ? st.page * pageSize + 1 : 0;
  const to = Math.min(sorted.length, (st.page + 1) * pageSize);
  const pager = noun ? `<div class="pager wide">
      <span class="muted">${from}–${to} van ${sorted.length.toLocaleString('nl-NL')} ${esc(noun)} · klik op een kolomkop om te sorteren</span>
      <span class="pager-btns"><button type="button" class="btn-quiet" data-tabel="${esc(id)}" data-page="${st.page - 1}" ${st.page === 0 ? 'disabled' : ''}>Vorige</button>
      <button type="button" class="btn-quiet" data-tabel="${esc(id)}" data-page="${st.page + 1}" ${st.page >= pages - 1 ? 'disabled' : ''}>Volgende</button></span>
    </div>` : pageSize && sorted.length > pageSize ? `<div class="pager">
      <span class="small muted">${from}–${to} van ${sorted.length.toLocaleString('nl-NL')}</span>
      <button type="button" class="btn-quiet" data-tabel="${esc(id)}" data-page="${st.page - 1}" ${st.page === 0 ? 'disabled' : ''}>‹ Vorige</button>
      <span class="small">Pagina ${st.page + 1} van ${pages}</span>
      <button type="button" class="btn-quiet" data-tabel="${esc(id)}" data-page="${st.page + 1}" ${st.page >= pages - 1 ? 'disabled' : ''}>Volgende ›</button>
    </div>` : '';
  return `<div class="tabel-wrap"><table class="tabel"${minWidth ? ` style="min-width:${minWidth}px"` : ''}>${caption ? `<caption class="sr-only">${esc(caption)}</caption>` : ''}
    <thead><tr>${th}</tr></thead><tbody>${body}</tbody>${footer ? `<tfoot>${footer}</tfoot>` : ''}</table></div>${pager}`;
}
