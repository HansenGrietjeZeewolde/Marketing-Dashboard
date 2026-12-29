// =====================================================================
// De grafieken van de startpagina, in twee weergaven op dezelfde tijdlijn:
//   LosseGrafieken  per cijfer een eigen grafiek met een eigen as, onder elkaar
//   Lijnen          alles in één grafiek, elke lijn met een eigen schaal (onderaan nul)
// Kolommen zijn aanklikbaar.
// Aanwijzen gaat zonder het scherm opnieuw te tekenen: zie bindLijnen.
// =====================================================================
import { esc, attr, nl } from './opmaak.js';
import { smooth } from '../historie.js';

const W = 1240, H = 416, X0 = 24, X1 = 1120, BODEM = 380;
let TIPS = [];   // per kolom: { x, naam, noot, rijen, punten }

// kolommen: [{ label, naam, noot, vet, set, jaar, loopt }]; lijnen: [{ label, kleur, licht, waarden, onbekend }]
// focus: index van de uitgelichte lijn of -1; schim: { waarden, label } = vorig jaar (alleen bij focus)
// jaarblokken: jaartallen boven groepen van 12 maanden; banden: gemarkeerde kolommen
export function Lijnen({ kolommen, lijnen, focus = -1, schim = null, jaarblokken = [], banden = [], ariaLabel }) {
  const w = (X1 - X0) / kolommen.length, mid = (j) => +(X0 + (j + 0.5) * w).toFixed(1), last = kolommen.length - 1;
  const paths = [], dots = [], texts = [], ends = [];
  const punten = kolommen.map(() => []);
  const text = (x, y, a, s, wt, c, t) => texts.push(`<text x="${x}" y="${y}" text-anchor="${a}" font-size="${s}" font-weight="${wt}" fill="${c}" paint-order="stroke" stroke="#ffffff" stroke-width="4" stroke-linejoin="round">${esc(t)}</text>`);
  const path = (d, c, sw, dash) => d && paths.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"></path>`);

  jaarblokken.forEach((y, n) => {
    text(+(X0 + (n * 12 + 6) * w).toFixed(1), 22, 'middle', 15, 800, '#2B1E3F', String(y));
    if (n) path(`M${(X0 + n * 12 * w).toFixed(1)} 10V${BODEM}`, '#CFC7DB', 1.5, y - jaarblokken[n - 1] > 1 ? '' : '4 5');
  });
  // De uitgelichte lijn als laatste, zodat hij bovenop ligt.
  const volgorde = lijnen.map((_, i) => i).filter((i) => i !== focus).concat(focus >= 0 ? [focus] : []);
  for (const i of volgorde) {
    const l = lijnen[i], v = l.waarden, ok = v.filter((x) => x !== null), g = i === focus && schim ? schim.waarden : [];
    if (!ok.length && !g.some((x) => x !== null)) continue;
    const hi = Math.max(1, ...ok, ...g.filter((x) => x !== null));
    const Y = (x) => +(BODEM - (x / hi) * (BODEM - 48)).toFixed(1);
    const aan = focus < 0 || i === focus, kleur = aan ? l.kleur : l.licht;
    const runs = [[]];
    let e = -1;
    v.forEach((x, j) => {
      if (j && jaarblokken.length && kolommen[j].jaar - kolommen[j - 1].jaar > 1) runs.push([]);
      if (x === null) { runs.push([]); return; }
      runs[runs.length - 1].push([mid(j), Y(x)]);
      e = j;
      const loopt = kolommen[j].loopt;
      punten[j].push([Y(x), kleur, loopt]);
      if (aan) dots.push(`<circle cx="${mid(j)}" cy="${Y(x)}" r="${kolommen.length > 24 ? 3 : 4}" fill="${loopt ? '#ffffff' : kleur}" stroke="${kleur}" stroke-width="2"></circle>`);
    });
    path(runs.map(smooth).filter(Boolean).join(' '), kleur, focus >= 0 && aan ? 3.5 : 2.5, '');
    if (g.some((x) => x !== null)) {
      const gr = [[]];
      let ge = 0;
      g.forEach((x, j) => { if (x === null) gr.push([]); else { gr[gr.length - 1].push([mid(j), Y(x)]); ge = j; } });
      path(gr.map(smooth).filter(Boolean).join(' '), l.kleur, 2, '7 6');
      ends.push({ x: mid(ge) + 12, y: Y(g[ge]) + 5, t: schim.label, aan: false, c: l.licht });
    }
    if (e >= 0) ends.push({ x: mid(e) + 12, y: Y(v[e]) + 5, t: l.label, aan, c: l.kleur });
    if (i === focus && ok.length > 1) {
      const top = Math.max(...ok), laag = Math.min(...ok);
      for (const x of top === laag ? [top] : [top, laag]) {
        const j = v.indexOf(x), rand = j === e;
        text(rand ? mid(j) - 14 : mid(j), Y(x) + (rand ? -4 : -12), rand ? 'end' : 'middle', 14, 800, '#2B1E3F', nl(x));
      }
    }
  }
  // Namen aan het eind van de lijnen, zonder overlap en niet onder de as.
  ends.sort((a, b) => a.y - b.y);
  for (let n = 0; n < 30; n++) for (let q = 1; q < ends.length; q++) {
    const gap = ends[q].y - ends[q - 1].y;
    if (gap < 17) { ends[q].y += (17 - gap) / 2; ends[q - 1].y -= (17 - gap) / 2; }
  }
  const over = ends.length ? Math.max(0, ends[ends.length - 1].y - BODEM - 6) : 0;
  for (const e of ends) {
    dots.push(`<circle cx="${e.x + 5}" cy="${(e.y - over - 5).toFixed(1)}" r="4" fill="${e.c}"></circle>`);
    text(e.x + 16, +(e.y - over).toFixed(1), 'start', 13, e.aan ? 700 : 400, e.aan ? '#2B1E3F' : '#6B5E7A', e.t);
  }
  TIPS = kolommen.map((k, j) => ({ x: mid(j), naam: k.naam, noot: k.noot, punten: punten[j],
    rijen: lijnen.flatMap((l, i) => [
      { c: l.kleur, label: l.label, v: l.waarden[j] === null ? (l.onbekend?.(j) || 'onbekend') : nl(Math.round(l.waarden[j])), weet: l.waarden[j] !== null },
      ...(i === focus && schim ? [{ c: l.licht, label: schim.label, v: schim.waarden[j] === null ? 'onbekend' : nl(Math.round(schim.waarden[j])), weet: false }] : [])]) }));

  const cols = kolommen.map((k, j) => `<text x="${mid(j)}" y="${BODEM + 26}" text-anchor="middle" font-size="13" font-weight="${k.vet ? 800 : 400}" fill="#2B1E3F">${esc(k.label)}</text>
    <rect class="lk" data-kolom="${j}" data-set="${attr(k.set)}" x="${(X0 + j * w).toFixed(1)}" y="10" width="${w.toFixed(1)}" height="${BODEM + 24}" fill="transparent"></rect>`).join('');
  return `<div class="lijnen-scroll"><div class="lijnen" data-lijnen>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">
      ${banden.map((j) => `<rect x="${(X0 + j * w).toFixed(1)}" y="10" width="${w.toFixed(1)}" height="${BODEM - 10}" rx="10" fill="#F1ECF8"></rect>`).join('')}
      <line x1="${X0}" x2="${X1}" y1="${BODEM}" y2="${BODEM}" stroke="#B9AECB"></line>
      <line class="lk-lijn" y1="20" y2="${BODEM}" stroke="#6B5E7A" visibility="hidden"></line>
      ${paths.join('')}${dots.join('')}<g class="lk-punten"></g>${texts.join('')}${cols}
    </svg><div class="lk-tip" hidden></div></div></div>`;
}

// ---------- losse grafieken ----------
const L0 = 214, L1 = 1140, BAAN = 104;
const kort = (v) => (v >= 1e6 ? `${nl(v / 1e6, v % 1e6 ? (v % 1e5 ? 2 : 1) : 0)} mln` : nl(Math.round(v)));
// Mooie as met drie getallen. `vanNul` false: de as mag hoger beginnen (volgers), anders is de lijn plat.
export function as3(waarden, vanNul = true) {
  const hi = Math.max(...waarden), lo = vanNul ? 0 : Math.min(...waarden);
  const nodig = Math.max((hi - lo) / 2, vanNul ? 0.5 : hi * 0.01, 1e-9);
  let macht = 10 ** Math.floor(Math.log10(nodig));
  for (;; macht *= 10) for (const f of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) {
    const stap = f * macht;
    if (stap < 1 || !Number.isInteger(stap)) continue;
    const onder = vanNul ? 0 : Math.floor(lo / stap) * stap;
    if (onder + 2 * stap >= hi) return [onder, onder + stap, onder + 2 * stap];
  }
}

// kolommen: [{ label, naam, noot, vet, set, jaar, loopt }]
// lijnen: [{ id, label, kleur, licht, waarden, vorig (zelfde maanden een jaar eerder, of null), onbekend }]
// vorigNaam: naam van de stippellijn · jaarblokken: jaartallen boven groepen van 12 maanden
// banden: gemarkeerde kolommen
export function LosseGrafieken({ kolommen, lijnen, vorigNaam = '', jaarblokken = [], banden = [], ariaLabel }) {
  const w = (L1 - L0) / kolommen.length, mid = (j) => +(L0 + (j + 0.5) * w).toFixed(1);
  const BOVEN = jaarblokken.length ? 34 : 12, BODEM = BOVEN + lijnen.length * BAAN, H = BODEM + 36;
  const out = [], punten = kolommen.map(() => []);
  const text = (x, y, a, s, wt, c, t) => out.push(`<text x="${x}" y="${y}" text-anchor="${a}" font-size="${s}" font-weight="${wt}" fill="${c}" paint-order="stroke" stroke="#ffffff" stroke-width="4" stroke-linejoin="round">${esc(t)}</text>`);
  const path = (d, c, sw, dash) => d && out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"></path>`);
  const lijn = (v, Y) => {
    const runs = [[]];
    v.forEach((x, j) => {
      if (j && jaarblokken.length && kolommen[j].jaar - kolommen[j - 1].jaar > 1) runs.push([]);
      if (x === null) runs.push([]); else runs[runs.length - 1].push([mid(j), Y(x)]);
    });
    return runs.map(smooth).filter(Boolean).join(' ');
  };
  jaarblokken.forEach((y, n) => {
    text(+(L0 + (n * 12 + 6) * w).toFixed(1), 20, 'middle', 15, 800, '#2B1E3F', String(y));
    if (n) path(`M${(L0 + n * 12 * w).toFixed(1)} 10V${BODEM - 14}`, '#CFC7DB', 1.5, y - jaarblokken[n - 1] > 1 ? '' : '4 5');
  });
  lijnen.forEach((l, i) => {
    const top = BOVEN + i * BAAN + 14, bodem = BOVEN + (i + 1) * BAAN - 14;
    const ok = [...l.waarden, ...(l.vorig || [])].filter((x) => x !== null);
    out.push(`<circle cx="6" cy="${top + 9}" r="5" fill="${l.kleur}"></circle>`);
    text(18, top + 14, 'start', 15, 800, '#2B1E3F', l.label);
    if (!ok.length) {
      out.push(`<line x1="${L0}" x2="${L1}" y1="${bodem}" y2="${bodem}" stroke="#ECE6F3"></line>`);
      text((L0 + L1) / 2, (top + bodem) / 2 + 5, 'middle', 13, 400, '#6B5E7A', 'Geen cijfers in deze periode');
      return;
    }
    const as = as3(ok, l.id !== 'followers'), Y = (x) => +(bodem - ((x - as[0]) / (as[2] - as[0])) * (bodem - top)).toFixed(1);
    as.forEach((t, n) => {
      out.push(`<line x1="${L0}" x2="${L1}" y1="${Y(t)}" y2="${Y(t)}" stroke="${n ? '#F1ECF6' : '#CFC7DB'}"></line>`);
      text(L0 - 10, Y(t) + 4, 'end', 12, 400, '#6B5E7A', kort(t));
    });
    if (l.vorig) path(lijn(l.vorig, Y), l.kleur, 2, '3 6');
    path(lijn(l.waarden, Y), l.kleur, 2.5, '');
    let e = -1;
    l.waarden.forEach((x, j) => {
      if (x === null) return;
      e = j;
      punten[j].push([Y(x), l.kleur, kolommen[j].loopt]);
      out.push(`<circle cx="${mid(j)}" cy="${Y(x)}" r="${kolommen.length > 24 ? 2.5 : 3.5}" fill="${kolommen[j].loopt ? '#ffffff' : l.kleur}" stroke="${l.kleur}" stroke-width="2"></circle>`);
    });
    if (e >= 0) text(+(mid(e) + 11).toFixed(1), Y(l.waarden[e]) + 5, 'start', 13, 800, '#2B1E3F', kort(l.waarden[e]));
  });
  const g = (x) => (x === null ? 'onbekend' : nl(Math.round(x)));
  TIPS = kolommen.map((k, j) => ({ x: mid(j), naam: k.naam, noot: k.noot, punten: punten[j],
    rijen: lijnen.map((l) => ({ c: l.kleur, label: l.label, v: l.waarden[j] === null ? (l.onbekend?.(j) || 'onbekend') : g(l.waarden[j]), weet: l.waarden[j] !== null,
      vorig: l.vorig ? `${vorigNaam}: ${g(l.vorig[j])}` : '' })) }));

  const cols = kolommen.map((k, j) => `<text x="${mid(j)}" y="${BODEM + 14}" text-anchor="middle" font-size="13" font-weight="${k.vet ? 800 : 400}" fill="#2B1E3F">${esc(k.label)}</text>
    <rect class="lk" data-kolom="${j}" data-set="${attr(k.set)}" x="${(L0 + j * w).toFixed(1)}" y="6" width="${w.toFixed(1)}" height="${BODEM + 22}" fill="transparent"></rect>`).join('');
  return `<div class="lijnen-scroll"><div class="lijnen" data-lijnen>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">
      ${banden.map((j) => `<rect x="${(L0 + j * w).toFixed(1)}" y="${BOVEN - 4}" width="${w.toFixed(1)}" height="${BODEM - BOVEN + 26}" rx="10" fill="#F1ECF8"></rect>`).join('')}
      <line class="lk-lijn" y1="${BOVEN}" y2="${BODEM - 10}" stroke="#6B5E7A" visibility="hidden"></line>
      ${out.join('')}<g class="lk-punten"></g>${cols}
    </svg><div class="lk-tip" hidden></div></div></div>`;
}

export function bindLijnen(root) {
  const uit = (box) => {
    box.querySelector('.lk-tip').hidden = true;
    box.querySelector('.lk-lijn').setAttribute('visibility', 'hidden');
    box.querySelector('.lk-punten').innerHTML = '';
  };
  root.addEventListener('pointerover', (e) => {
    const box = e.target.closest?.('[data-lijnen]');
    if (!box) return;
    const kol = e.target.closest('[data-kolom]');
    const t = kol && TIPS[Number(kol.dataset.kolom)];
    if (!t) { uit(box); return; }
    const lijn = box.querySelector('.lk-lijn');
    lijn.setAttribute('x1', t.x); lijn.setAttribute('x2', t.x); lijn.setAttribute('visibility', 'visible');
    box.querySelector('.lk-punten').innerHTML = t.punten.map(([y, c, loopt]) => `<circle cx="${t.x}" cy="${y}" r="6" fill="${loopt ? '#ffffff' : c}" stroke="${c}" stroke-width="2"></circle>`).join('');
    const tip = box.querySelector('.lk-tip'), links = (t.x / W) * 100, om = links > 55;
    tip.innerHTML = `<b class="lk-naam">${esc(t.naam)}</b>${t.rijen.map((r) => `<span class="lk-rij"><i style="background:${r.c}"></i><span>${esc(r.label)}</span><span class="${r.weet ? 'b' : 'muted'}">${esc(r.v)}</span>${r.vorig ? `<span class="lk-vorig muted">${esc(r.vorig)}</span>` : ''}</span>`).join('')}<span class="tiny muted">${esc(t.noot)}</span>`;
    tip.style.left = `${(links + (om ? -1.5 : 1.5)).toFixed(1)}%`;
    tip.style.transform = `translateX(${om ? '-100%' : '0'})`;
    tip.hidden = false;
  });
  root.addEventListener('pointerout', (e) => {
    const box = e.target.closest?.('[data-lijnen]');
    if (box && !box.contains(e.relatedTarget)) uit(box);
  });
}

// Staafjes met het getal erboven (weergaven per post, posts per week).
// staven: [{ v, naam, x (label eronder), licht }]; fmt: getal → tekst
export function Staafjes({ staven, kleur, licht, fmt, ariaLabel }) {
  const hi = Math.max(0.001, ...staven.map((s) => s.v || 0)), w = 590 / staven.length, weinig = staven.length <= 14;
  return `<svg class="staafjes" viewBox="0 0 600 176" role="img" aria-label="${esc(ariaLabel)}"><line x1="5" x2="595" y1="150" y2="150" stroke="#B9AECB"></line>${staven.map((s, j) => {
    const h = ((s.v || 0) / hi) * 118, mx = (5 + (j + 0.5) * w).toFixed(1);
    return `<rect x="${(5 + j * w + w * 0.14).toFixed(1)}" y="${(150 - h).toFixed(1)}" width="${(w * 0.72).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${s.licht ? licht : kleur}"><title>${esc(`${s.naam}: ${s.v === null ? 'onbekend' : fmt(s.v)}`)}</title></rect>${
      weinig && s.v !== null ? `<text x="${mx}" y="${(144 - h).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#2B1E3F">${esc(s.v >= 10000 ? `${nl(s.v / 1000, 1)}k` : fmt(s.v))}</text>` : ''}${
      s.x ? `<text x="${mx}" y="168" text-anchor="middle" font-size="12" fill="#4A3D5C">${esc(s.x)}</text>` : ''}`;
  }).join('')}</svg>`;
}
