// =====================================================================
// Scherm: Mini-overzicht (ontwerp: ontwerp/portaalstijl/PDef-Mini.dc.html)
// Alleen lezen, compact per locatie: kernzin · vier cijfers (laatste maand
// tegenover de maand ervoor) · bereik per maand · posts met het meeste bereik.
// Adres: #/mini/bb?mp=3   (mp: 1 = laatste maand, 3, 6, jaar, alles)
// =====================================================================
import { loc, monthKpis, comparableKpis, comparableFollowers, followers, postsIn, isAdPost, dayLabel, rankTitle, TYPE_LABEL, PLATFORM_LABEL } from '../data.js';
import { beginTekst } from '../begindata.js';
import { FIRST_MONTH, MON, monthRange, addMonths, currentMonth, shortMonth } from '../components/periode.js';
import { LOCATIE_KLEUR } from '../components/keuze.js';
import { esc, attr, nl } from '../components/opmaak.js';

const ORDER = ['bb', 'hg', 'kbb', 'hbvp'];   // volgorde zoals in het ontwerp
const MAAND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const longMonth = (m) => `${MAAND[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const k1 = (v) => (v >= 1000 ? `${nl(v / 1000, 1)}k` : nl(v));

export function renderMini({ data, location, query }) {
  const now = currentMonth();
  const last = addMonths(now, -1);            // laatste hele maand
  const allowedIds = ORDER.filter((id) => data.allowed.includes(id));
  const color = location === 'alle' ? '#C8283C' : LOCATIE_KLEUR[location].kleur;
  const name = location === 'alle' ? 'Alle locaties' : loc(location).short;

  // ---------- periode ----------
  const PER = [
    ['1', cap1(longMonth(last)), [last]],
    ['3', 'Laatste 3 maanden', monthRange(addMonths(last, -2), last)],
    ['6', 'Laatste 6 maanden', monthRange(addMonths(last, -5), last)],
    ['jaar', 'Dit jaar', monthRange(`${last.slice(0, 4)}-01`, last)],
    ['alles', 'Alles', monthRange(FIRST_MONTH, last)]
  ];
  const mp = PER.some(([k]) => k === query.get('mp')) ? query.get('mp') : '1';
  const [, perLabel, months] = PER.find(([k]) => k === mp);
  const n = months.length;

  // ---------- kerncijfers: laatste maand tegenover de maand ervoor ----------
  const sel = { location, platform: 'samen' };
  const cur = monthKpis(data.posts, data.accountMonthly, { ...sel, month: last });
  const prev = monthKpis(data.posts, data.accountMonthly, { ...sel, month: addMonths(last, -1) });
  const fc = followers(data.accountMonthly, { ...sel, month: last }).total;
  // Vergelijken: alleen accounts die in beide maanden een cijfer hebben.
  const folC = comparableFollowers(data.accountMonthly, { ...sel, month: last, cmpMonth: addMonths(last, -1) });
  const cmp = comparableKpis(cur, prev);
  const prevName = shortMonth(addMonths(last, -1));
  const delta = (a, b, abs, part = '') => {
    if (a === null || a === undefined || b === null || b === undefined || (!abs && !b)) return `<span class="mini-d">${esc(MAAND[Number(addMonths(last, -1).slice(5)) - 1])} niet bekend</span>`;
    const up = a >= b;
    const txt = abs ? nl(Math.abs(a - b)) : `${nl(Math.abs(a / b - 1) * 100, 1)}%`;
    return `<span class="mini-d ${up ? 'up' : 'down'}">${up ? '▲ +' : '▼ −'}${txt} vs ${esc(prevName)}${part ? ` (${esc(part)})` : ''}</span>`;
  };
  const only = folC.partial ? (folC.platforms.length === 1 ? `alleen ${PLATFORM_LABEL[folC.platforms[0]]}` : 'deels') : '';
  // Is het cijfer zelf onbekend, dan ook geen tekst over de maand ervoor.
  const kd = (m) => (cur[m] === null ? '<span class="mini-d">nog niet volledig bekend</span>' : delta(cmp.c[m], cmp.p[m], false, cmp.scope[m] ? 'deels' : ''));
  const kpi = (label, v, d) => `<div class="mini-kpi"><span class="kpi-label">${esc(label)}</span><span class="mini-v">${esc(nl(v))}</span>${d}</div>`;
  const begin = (m) => { const t = beginTekst(m, 'samen', [last, addMonths(last, -1)]); return t ? `<span class="kpi-start">${esc(t)}</span>` : ''; };
  const kpis = [
    kpi('Volgers', fc, delta(folC.c, folC.p, true, only) + begin('followers')),
    kpi('Bereik', cur.reach, kd('reach')),
    kpi('Weergaven', cur.views, kd('views')),
    kpi('Interacties', cur.interactions, cur.approx && cur.interactions !== null ? '<span class="mini-d">niet te vergelijken</span>' : kd('interactions'))
  ].join('');

  // ---------- bereik per maand: minstens 6 maanden, de gekozen periode gekleurd ----------
  const take = Math.max(n, 6);
  const shown = monthRange(addMonths(last, -(take - 1)), last).filter((m) => m >= FIRST_MONTH);
  const reach = shown.map((m) => monthKpis(data.posts, data.accountMonthly, { ...sel, month: m }).reach);
  const selFrom = shown.length - Math.min(n, shown.length);
  const max = Math.max(1, ...reach.filter((v) => v !== null));
  const X = (i) => (shown.length === 1 ? 320 : 30 + i * (580 / (shown.length - 1)));
  const Y = (v) => 180 - (v / max) * 150;
  // Maanden zonder uniek bereik krijgen geen punt.
  const pts = reach.map((v, i) => ({ x: Math.round(X(i)), y: v === null ? null : Math.round(Y(v)), v, m: shown[i], sel: i >= selFrom, lastPt: i === shown.length - 1 })).filter((p) => p.v !== null);
  const selPts = pts.filter((p) => p.sel);
  const selList = selPts.length === 1 ? [selPts[0], selPts[0]] : selPts;
  const line = (list) => list.map((p) => `${p.x},${p.y}`).join(' ');
  const area = selList.length ? `${selList[0].x},190 ${line(selList)} ${selList[selList.length - 1].x},190` : '';
  const nameOf = (m, i) => `${MON[Number(m.slice(5)) - 1]}${i === 0 || m.endsWith('-01') ? ` '${m.slice(2, 4)}` : ''}`;
  const chart = reach.some((v) => v > 0) ? `<div class="mini-chart">
      <svg role="img" aria-label="Bereik per maand, ${esc(name)}" viewBox="0 0 640 220">
        <line x1="20" y1="190" x2="620" y2="190" stroke="#ECE6F3"></line>
        <polygon points="${area}" fill="${color}" fill-opacity="0.10"></polygon>
        <polyline points="${line(pts)}" fill="none" stroke="#C9BEDA" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></polyline>
        <polyline points="${line(selList)}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"></polyline>
        ${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${p.lastPt ? 6 : 4}" fill="${p.sel ? color : '#C9BEDA'}" stroke="#FFFFFF" stroke-width="2"><title>${esc(shortMonth(p.m))}: ${esc(nl(p.v))}</title></circle>`).join('')}
      </svg>
      ${pts.map((p, i) => `<span aria-hidden="true" class="mini-pl" style="left:${(p.x / 640 * 100).toFixed(2)}%;top:${((p.y - 8) / 220 * 100).toFixed(2)}%;font-weight:${p.sel ? 700 : 500};color:${p.sel ? '#2B1E3F' : '#6B5E7A'}">${esc(k1(p.v))}</span>
        <span aria-hidden="true" class="mini-xl" style="left:${(p.x / 640 * 100).toFixed(2)}%">${esc(nameOf(p.m, shown.indexOf(p.m)))}</span>`).join('')}
    </div>` : '<p class="small muted">Het unieke bereik van deze maanden is nog niet bekend.</p>';

  // ---------- kernzin ----------
  const sumSel = selPts.reduce((a, p) => a + p.v, 0);
  let headline;
  if (n === 1 && cur.reach === null) {
    headline = cur.views === null ? `${name}: ${longMonth(last)} is nog niet compleet.` : `${name}: ${nl(cur.views)} weergaven in ${longMonth(last)}.`;
  } else if (n === 1) {
    const yearMonths = monthRange(`${last.slice(0, 4)}-01`, last).filter((m) => m >= FIRST_MONTH);
    const yearReach = yearMonths.map((m) => monthKpis(data.posts, data.accountMonthly, { ...sel, month: m }).reach);
    const best = yearReach.length > 2 && yearReach.every((v) => v !== null) && cur.reach >= Math.max(...yearReach) && cur.reach > 0;
    const ratio = cmp.p.reach && !cmp.scope.reach ? cur.reach / prev.reach : null;
    const vs = ratio === null ? '' : ratio >= 1.8 ? `, bijna ${nl(Math.round(ratio))}× zoveel als in ${MAAND[Number(addMonths(last, -1).slice(5)) - 1]}`
      : `, ${ratio >= 1 ? '+' : '−'}${nl(Math.abs(ratio - 1) * 100, 1)}% tegenover ${MAAND[Number(addMonths(last, -1).slice(5)) - 1]}`;
    headline = best ? `Het beste bereik van het jaar: ${nl(cur.reach)} in ${MAAND[Number(last.slice(5)) - 1]}${vs}.`
      : `${name}: ${nl(cur.reach)} bereik in ${longMonth(last)}${vs}.`;
  } else {
    const top = [...selPts].sort((a, b) => b.v - a.v)[0];
    headline = selPts.length < Math.min(n, shown.length) ? `${name}: het bereik over ${perLabel.toLowerCase()} is niet voor elke maand bekend.`
      : `${nl(sumSel)} bereik opgeteld over ${perLabel.toLowerCase()}; ${MAAND[Number(top.m.slice(5)) - 1]} was de sterkste maand.`;
  }

  // ---------- posts met het meeste bereik ----------
  const top = postsIn(data.posts, { location, platform: 'samen', months })
    .filter((p) => !isAdPost(p) && p.reach !== null && p.reach !== undefined).sort((a, b) => (b.reach || 0) - (a.reach || 0)).slice(0, 3);
  const capText = (p) => String(p.caption || '').replace(/\s+/g, ' ').trim() || '(geen tekst)';
  const topHtml = top.length ? top.map((p, i) => `<div class="mini-top">
      <span class="mini-rank" style="color:${color}">${i + 1}</span>
      <div style="min-width:0"><div class="mini-cap">${p.permalink ? `<a href="${esc(p.permalink)}" target="_blank" rel="noopener">${esc(capText(p))}</a>` : esc(capText(p))}</div>
        <div class="small muted">${location === 'alle' ? esc(loc(p.location_id).short) + ' · ' : ''}${PLATFORM_LABEL[p.platform]} · ${esc((TYPE_LABEL[p.media_type] || '').toLowerCase())} · ${esc(dayLabel(p).replace(/^\S+ /, ''))}</div></div>
      <span class="b">${nl(p.reach)}</span></div>`).join('') : '<p class="small muted">Geen posts in deze periode.</p>';

  // ---------- keuzes ----------
  const chip = (id, label) => {
    const on = location === id;
    const k = LOCATIE_KLEUR[id];
    const bg = k ? k.kleur : '#C8283C', fg = k ? k.tekst : '#FFFFFF';
    const style = on ? `border-color:${bg};background:${bg};color:${fg}` : '';
    return `<button type="button" class="lchip" style="${style}" aria-pressed="${on}" data-set="${attr({ '@plaats': id })}">${k ? `<span class="dot" style="background:${on ? fg : k.kleur}" aria-hidden="true"></span>` : ''}${esc(label)}</button>`;
  };
  const locChips = `<div class="lchips mini-locs" role="group" aria-label="Locatie">${allowedIds.length > 1 ? chip('alle', 'Alle locaties') : ''}${allowedIds.map((id) => chip(id, loc(id).short)).join('')}</div>`;
  const perChips = PER.map(([k, l]) => `<button type="button" class="pchip mini-p${mp === k ? ' on' : ''}" aria-pressed="${mp === k}" data-set="${attr({ mp: k === '1' ? null : k })}">${esc(l)}</button>`).join('');

  return `<div class="mini">
    <div class="mini-band">
      <div class="mini-who"><span class="mini-dot" style="background:${color}" aria-hidden="true"></span>
        <h1>${esc(name)}</h1><span class="muted small">· social media, ${esc(perLabel.toLowerCase())}</span></div>
      <span class="ro-pill"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>Alleen lezen</span>
    </div>
    ${locChips}
    <section aria-label="Periode" class="mini-per"><span class="muted" style="margin-right:6px">Periode</span>${perChips}</section>
    <p class="mini-head">${esc(headline)}</p>
    <section aria-label="Kerncijfers ${esc(longMonth(last))}" class="mini-kpis">${kpis}</section>
    <section class="card"><h2 style="font-size:17px">Bereik per maand</h2>${chart}${beginTekst('reach', 'samen', shown) ? `<p class="start-note">${esc(beginTekst('reach', 'samen', shown))}</p>` : ''}</section>
    <section class="card" style="gap:4px"><h2 style="font-size:17px;margin-bottom:8px">${esc(rankTitle('reach', top.length))}</h2>${topHtml}${top.length ? '<p class="small muted">Samenwerkingen van andere accounts staan niet in deze lijst.</p>' : ''}</section>
    <p class="small muted">Cijfers van ${esc(longMonth(last))} tegenover ${esc(longMonth(addMonths(last, -1)))}. Volgers: Facebook en Instagram samen. Bereik: uniek per maand en account, daarna opgeteld, dus dezelfde persoon kan vaker meetellen. Interacties: Facebook is zelf berekend, dus lager dan in Business Suite. “–” betekent dat een cijfer (nog) niet voor alle accounts bekend is. Betaalde weergaven tellen mee. Vragen over de cijfers? Neem contact op met marketing.</p>
  </div>`;
}
