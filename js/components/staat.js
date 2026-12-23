// =====================================================================
// Gedeelde staat en klikafhandeling voor de onderdelen in js/components/.
// - Alles wat in een link mee moet (periode, filters) staat in de URL:
//   #/data/alle?van=2026-10&tot=2026-10&vgl=vorige&p=samen
// - Wat alleen tijdelijk op het scherm geldt (balk open, sorteren, bladeren)
//   staat in `ui` en overleeft een nieuwe weergave, maar geen herladen.
// =====================================================================
export const ui = {
  periode: { open: false, pending: false },  // PeriodePicker: maandenbalk open, wacht op eindmaand
  tabel: {},                                  // per tabel-id: { key, dir, page }
  download: {},                               // per knop-id: () => ({ filename, sheets })
  melding: {},                                // per knop-id: tekst na downloaden
  zoek: {},                                   // per zoekveld-id: ingetypte tekst
  keuze: {}                                   // ZoekKeuze: per id open (true) of dicht
};

export function readHash() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  return { parts: (path || '').split('/').filter(Boolean), query: new URLSearchParams(qs || '') };
}

// Pas de URL aan. Sleutel "@plaats" zet het tweede deel van het pad (de locatie).
// Waarde null haalt de parameter weg.
export function setQuery(changes) {
  const { parts, query } = readHash();
  for (const [k, v] of Object.entries(changes)) {
    if (k === '@plaats') { parts[0] = parts[0] || 'data'; parts[1] = v; continue; }
    if (v === null || v === undefined) query.delete(k); else query.set(k, v);
  }
  const qs = query.toString();
  const next = `#/${parts.join('/')}${qs ? '?' + qs : ''}`;
  if (next === location.hash) return false;
  location.hash = next;
  return true;
}

// Koppelt de klikken van alle onderdelen. `rerender` tekent het scherm opnieuw
// als er alleen iets in `ui` veranderde (de URL bleef gelijk).
export function bindComponents(root, rerender) {
  // Keuzelijsten met data-select="sleutel": de keuze komt in de URL ("alle" = weg).
  root.addEventListener('change', (e) => {
    const el = e.target.closest('select[data-select]');
    if (!el) return;
    if (!setQuery({ [el.dataset.select]: el.value === 'alle' ? null : el.value })) rerender();
  });
  // Zoekvelden: tekst bewaren, terug naar pagina 1, opnieuw tekenen en de cursor terugzetten.
  root.addEventListener('input', (e) => {
    const el = e.target.closest('[data-zoek]');
    if (!el) return;
    const id = el.dataset.zoek;
    ui.zoek[id] = el.value;
    if (el.dataset.reset) for (const k of el.dataset.reset.split(',')) if (ui.tabel[k]) ui.tabel[k].page = 0;
    const pos = el.selectionStart;
    rerender();
    const again = root.querySelector(`[data-zoek="${id}"]`);
    if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch { /* type=search */ } }
  });

  // ZoekKeuze: openen/sluiten, toetsen, en dicht bij een klik ernaast.
  const closeKeuze = (id) => { ui.keuze[id] = false; ui.zoek[`keuze-${id}`] = ''; };
  const focusKeuze = (id) => root.querySelector(`[data-zk="${id}"] .zk-in`)?.focus();
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-keuze]');
    const inside = e.target.closest('[data-zk]');
    for (const id of Object.keys(ui.keuze)) {
      // Bij een klik op een andere knop of link tekent die actie het scherm opnieuw;
      // zelf opnieuw tekenen zou die klik hier wegnemen.
      if (ui.keuze[id] && (!inside || inside.dataset.zk !== id)) { closeKeuze(id); if (!btn && !e.target.closest('button,a,input,select,label')) rerender(); }
    }
    if (!btn) return;
    const id = btn.dataset.keuze;
    if (ui.keuze[id]) closeKeuze(id); else ui.keuze[id] = true;
    rerender();
    if (ui.keuze[id]) focusKeuze(id); else root.querySelector(`[data-keuze="${id}"]`)?.focus();
  });
  root.addEventListener('keydown', (e) => {
    const box = e.target.closest('[data-zk]');
    if (!box) return;
    const id = box.dataset.zk;
    const opts = [...box.querySelectorAll('.zk-opt')];
    const i = opts.indexOf(document.activeElement);
    if (e.key === 'Escape' && ui.keuze[id]) {
      e.preventDefault(); closeKeuze(id); rerender(); root.querySelector(`[data-keuze="${id}"]`)?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!ui.keuze[id]) { ui.keuze[id] = true; rerender(); focusKeuze(id); } else opts[Math.min(opts.length - 1, i + 1)]?.focus();
    } else if (e.key === 'ArrowUp' && ui.keuze[id]) {
      e.preventDefault(); if (i <= 0) focusKeuze(id); else opts[i - 1].focus();
    } else if (e.key === 'Enter' && e.target.classList.contains('zk-in')) {
      e.preventDefault(); opts[0]?.click();
    }
  });

  root.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-set],[data-periode],[data-tabel],[data-download]');
    if (!el || el.disabled || !root.contains(el)) return;

    if (el.dataset.periode) {
      const p = ui.periode;
      const a = el.dataset.periode;
      if (a === 'open') { p.open = true; p.pending = false; rerender(); return; }
      if (a === 'klaar') { p.open = false; p.pending = false; rerender(); return; }
      if (a === 'maand') {
        const m = el.dataset.maand;
        const { query } = readHash();
        if (!p.pending) { p.pending = true; if (!setQuery({ van: m, tot: m, periode: null })) rerender(); }
        else {
          const start = query.get('van') || m;
          p.pending = false;
          if (!setQuery({ van: start < m ? start : m, tot: start < m ? m : start, periode: null })) rerender();
        }
        return;
      }
    }

    if (el.dataset.set) {
      const changes = JSON.parse(el.dataset.set);
      if (el.dataset.sluit) { ui.periode.open = false; ui.periode.pending = false; }
      if (el.dataset.keuzeDicht) closeKeuze(el.dataset.keuzeDicht);
      if (el.dataset.reset) for (const k of el.dataset.reset.split(',')) if (ui.tabel[k]) ui.tabel[k].page = 0;
      // data-naar: na het opnieuw tekenen naar dat onderdeel scrollen.
      const naar = el.dataset.naar;
      if (naar) window.addEventListener('hashchange', () => setTimeout(() => document.getElementById(naar)?.scrollIntoView({ block: 'start' })), { once: true });
      if (!setQuery(changes)) rerender();
      return;
    }

    if (el.dataset.tabel) {
      const t = (ui.tabel[el.dataset.tabel] ??= { key: null, dir: 'desc', page: 0 });
      if (el.dataset.sort) {
        if (t.key === el.dataset.sort) t.dir = t.dir === 'desc' ? 'asc' : 'desc';
        else { t.key = el.dataset.sort; t.dir = el.dataset.num === '1' ? 'desc' : 'asc'; }
        t.page = 0;
      }
      if (el.dataset.page) t.page = Number(el.dataset.page);
      rerender();
      return;
    }

    if (el.dataset.download) {
      const id = el.dataset.download;
      const make = ui.download[id];
      if (!make) return;
      el.disabled = true;
      try {
        const { downloadExcel } = await import('./download.js');
        const spec = make();
        await downloadExcel(spec.filename, spec.sheets);
        ui.melding[id] = spec.melding || `Gedownload: ${spec.filename}`;
      } catch (err) {
        ui.melding[id] = '!Downloaden lukte niet: ' + err.message;
      }
      rerender();
    }
  });
}
