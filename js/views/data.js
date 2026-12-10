// =====================================================================
// Scherm: Data-overzicht (ontwerp: ontwerp/portaalstijl/PDef-Main.dc.html)
// Volgorde: filterblok · melding bron · kerncijfers · bereik per maand +
// verloop volgers · per locatie · beste momenten + wat werkt per soort post.
// Rekenwerk staat in data.js; hier alleen de weergave.
// =====================================================================
import {
  loc, followers, comparableKpis, periodKpis, postsIn, monthlyReach, followerSeries,
  bestMoments, WEEKDAYS, SLOTS, byType, TYPE_PLURAL, PLATFORM_LABEL, BASIS_LABEL, autoInsights
} from '../data.js';
import { parsePeriode, PeriodePicker, FIRST_MONTH, MON, monthRange, addMonths, currentMonth, shortMonth } from '../components/periode.js';
import { LocatieChips, Segment } from '../components/keuze.js';
import { KpiKaart } from '../components/kpi.js';
import { Staafgrafiek, Lijngrafiek } from '../components/grafiek.js';
import { DownloadKnop } from '../components/download.js';
import { esc, nl, pct, deltaPct, deltaAbs, deltaPt, badge } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'bb', 'hbvp'];   // volgorde zoals in het ontwerp
const C_MAIN = '#C8283C', C_CMP = '#F4A27E', C_REST = '#D8D0E6';
const BRON = [['alle', 'Organisch + advertenties'], ['organisch', 'Organisch'], ['advertenties', 'Advertenties']];

export function readDataState(query) {
  return {
    p: parsePeriode(query, { compare: true }),
    platform: ['samen', 'facebook', 'instagram'].includes(query.get('p')) ? query.get('p') : 'samen',
    bron: BRON.some(([k]) => k === query.get('bron')) ? query.get('bron') : 'alle'
  };
}

export function renderData({ data, location, query }) {
  const { p, platform, bron } = readDataState(query);
  const now = currentMonth();
  const allowed = ORDER.filter((id) => data.allowed.includes(id)).map(loc);
  const sel = { location, platform };

  // ---------- kerncijfers ----------
  const k = periodKpis(data.posts, data.accountMonthly, { ...sel, months: p.months, bron });
  const kc = p.cmpOn ? periodKpis(data.posts, data.accountMonthly, { ...sel, months: p.cmonths, bron }) : null;
  const cmp = kc ? comparableKpis(k, kc) : null;
  const fol = followers(data.accountMonthly, { ...sel, month: p.tot });
  const folC = p.cmpOn ? followers(data.accountMonthly, { ...sel, month: p.ctot }) : null;
  const unk = k.unsplit;
  const cmpLbl = p.cmpOn ? p.cmpLabel + (cmp?.partial ? ' (deels)' : '') : '';
  const cv = (m) => (cmp && cmp.any ? cmp.p[m] : null);
  const dd = (m) => (cmp && cmp.any ? deltaPct(cmp.c[m], cmp.p[m]) : { text: '', dir: 'none' });
  const folNote = [
    platform === 'samen' && fol.missingPlatforms.length ? `Zonder ${fol.missingPlatforms.map((x) => PLATFORM_LABEL[x]).join(' en ')} (nog geen stand)` : '',
    fol.estimated ? 'teruggerekend vanaf vandaag' : '',
    fol.total !== null ? `eind ${shortMonth(p.tot)}` : 'Komt binnen via de Meta-koppeling'
  ].filter(Boolean).join(' · ');
  const reachNote = p.months.length > 1 ? 'Som van de maanden' : BASIS_LABEL[k.basis];
  const kpis = [
    KpiKaart({ label: 'Volgers', value: nl(fol.total), cmpLabel: p.cmpOn ? shortMonth(p.ctot) : '', cmpValue: nl(folC?.total),
      delta: folC && fol.missingPlatforms.join() === folC.missingPlatforms.join() ? deltaAbs(fol.total, folC.total) : { text: '', dir: 'none' }, note: folNote }),
    KpiKaart({ label: 'Weergaven', value: unk ? '–' : nl(k.views), cmpLabel: cmpLbl, cmpValue: unk ? '–' : nl(cv('views')), delta: unk ? {} : dd('views'), note: `${nl(k.posts)} posts` }),
    KpiKaart({ label: 'Bereik', value: nl(k.reach), cmpLabel: cmpLbl, cmpValue: nl(cv('reach')), delta: dd('reach'), note: bron === 'alle' ? reachNote : 'Totaal: Meta kan bereik niet splitsen' }),
    KpiKaart({ label: 'Interacties', value: unk ? '–' : nl(k.interactions), cmpLabel: cmpLbl, cmpValue: unk ? '–' : nl(cv('interactions')), delta: unk ? {} : dd('interactions'), note: 'Likes, reacties, gedeeld, opgeslagen' }),
    KpiKaart({ label: 'Engagement rate', value: unk ? '–' : pct(k.er), cmpLabel: cmpLbl, cmpValue: unk ? '–' : pct(cv('er')),
      delta: unk || !cmp?.any ? {} : deltaPt(cmp.c.er, cmp.p.er), note: 'Interacties ÷ bereik' })
  ].join('');

  // ---------- bereik per maand ----------
  const barMonths = monthRange(FIRST_MONTH, now);
  const reach = monthlyReach(data.posts, data.accountMonthly, { ...sel, months: barMonths });
  const inMain = (m) => m >= p.van && m <= p.tot;
  const inCmp = (m) => p.cmpOn && m >= p.cvan && m <= p.ctot;
  const kfmt = (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : nl(v));
  const bars = barMonths.map((m, i) => ({
    value: reach[i], color: inMain(m) ? C_MAIN : inCmp(m) ? C_CMP : C_REST,
    label: (inMain(m) || inCmp(m)) && reach[i] ? kfmt(reach[i]) : '',
    name: MON[Number(m.slice(5)) - 1].slice(0, 1), title: `${shortMonth(m)}: ${nl(reach[i])}`
  }));
  const groups = [...new Set(barMonths.map((m) => m.slice(0, 4)))].map((y) => ({ label: y, span: barMonths.filter((m) => m.startsWith(y)).length }));
  const range = (pred) => { const v = barMonths.map((m, i) => (pred(m) ? reach[i] : null)).filter((x) => x !== null); return { t: v.reduce((a, b) => a + b, 0), n: v.length }; };
  const A = range(inMain), B = range(inCmp);
  const avgA = A.n ? A.t / A.n : 0, avgB = B.n ? B.t / B.n : 0;
  const dAvg = deltaPct(avgA, avgB);
  const sumBox = `<div class="sumbox ${p.cmpOn ? '' : 'one'}">
      <div><span class="l">Bereik ${esc(p.label)}</span><span class="v">${nl(A.t)}</span><span class="l">${nl(avgA)} per maand</span></div>
      ${p.cmpOn ? `<div><span class="l">Bereik ${esc(p.cmpLabel)}</span><span class="v">${B.n ? nl(B.t) : '–'}</span><span class="l">${B.n ? nl(avgB) + ' per maand' : 'Geen gegevens van vóór ' + esc(shortMonth(FIRST_MONTH))}</span></div>
      <div><span class="l">Verschil per maand</span><span class="v ${dAvg.dir}">${dAvg.text || '–'}</span><span class="l">Gemiddelden, dus ook bij verschillende lengtes</span></div>` : ''}
    </div>`;
  const legend = `<div class="legend"><span><span class="sw main" aria-hidden="true"></span>${esc(p.label)}</span>${p.cmpOn ? `<span><span class="sw cmp" aria-hidden="true"></span>${esc(p.cmpLabel)}</span>` : ''}</div>`;

  // ---------- verloop volgers (altijd vorig en dit jaar) ----------
  const y2 = Number(now.slice(0, 4)), y1 = y2 - 1;
  const ym = (y) => monthRange(`${y}-01`, `${y}-12`);
  const f1 = followerSeries(data.accountMonthly, { ...sel, months: ym(y1) }).map((v, i) => (ym(y1)[i] <= now ? v : null));
  const f2 = followerSeries(data.accountMonthly, { ...sel, months: ym(y2) }).map((v, i) => (ym(y2)[i] <= now ? v : null));
  const refMonth = p.tot.startsWith(String(y2)) ? p.tot : now;
  const ri = Number(refMonth.slice(5)) - 1;
  const folDiff = f2[ri] !== null && f1[ri] !== null ? f2[ri] - f1[ri] : null;
  const folSentence = folDiff !== null
    ? `${MON[ri][0].toUpperCase()}${MON[ri].slice(1)} ${y2} tegenover ${MON[ri]} ${y1}: ${folDiff >= 0 ? '+' : '−'}${nl(Math.abs(folDiff))} volgers (${deltaPct(f2[ri], f1[ri]).text}). `
    : '';
  const folRows = MON.map((mName, i) => {
    const a = f1[i], b = f2[i];
    const d = a !== null && b !== null ? deltaAbs(b, a).text : '–';
    const g = a !== null && b !== null ? deltaPct(b, a).text : '–';
    return `<tr><td class="b">${mName}</td><td class="r">${nl(a)}</td><td class="r b">${nl(b)}</td><td class="r muted">${d}</td><td class="r muted">${g}</td></tr>`;
  }).join('');
  const scopeText = `${platform === 'samen' ? 'Facebook en Instagram' : PLATFORM_LABEL[platform]}, ${location === 'alle' ? `${allowed.length} locaties` : loc(location).short}`;

  // ---------- per locatie ----------
  const shown = location === 'alle' ? allowed : allowed.filter((l) => l.id === location);
  const locRows = shown.map((l) => {
    const s = { location: l.id, platform };
    const t = periodKpis(data.posts, data.accountMonthly, { ...s, months: p.months, bron });
    const tc = p.cmpOn ? periodKpis(data.posts, data.accountMonthly, { ...s, months: p.cmonths, bron }) : null;
    const c = tc ? comparableKpis(t, tc) : null;
    const f = followers(data.accountMonthly, { ...s, month: p.tot });
    return { l, t, c, f };
  });
  const tot = periodKpis(data.posts, data.accountMonthly, { location: 'alle', platform, months: p.months, bron });
  const totC = p.cmpOn ? comparableKpis(tot, periodKpis(data.posts, data.accountMonthly, { location: 'alle', platform, months: p.cmonths, bron })) : null;
  const totFol = followers(data.accountMonthly, { location: 'alle', platform, month: p.tot });
  const cell = (v, cls = '') => `<td class="r ${cls}">${v}</td>`;
  const rowHtml = (name, color, t, c, f, total = false) => `<tr class="${total ? 'total' : ''}">
      <td class="b">${color ? `<span class="locname"><span class="dot" style="background:${color}" aria-hidden="true"></span>${esc(name)}</span>` : esc(name)}</td>
      ${cell(nl(f.total))}${cell(nl(t.posts))}${cell(unk ? '–' : nl(t.views))}${cell(nl(t.reach), 'b')}
      ${p.cmpOn ? cell(c?.any ? nl(c.p.reach) : '–', 'muted') + cell(c?.any ? badge(deltaPct(c.c.reach, c.p.reach)) : '–') : ''}
      ${cell(unk ? '–' : nl(t.interactions))}${cell(unk ? '–' : pct(t.er))}</tr>`;
  const locTable = `<div class="scroll"><table class="dtable" style="min-width:860px">
      <thead><tr><th>Locatie</th><th class="r">Volgers</th><th class="r">Posts</th><th class="r">Weergaven</th><th class="r">Bereik ${esc(p.label)}</th>
      ${p.cmpOn ? `<th class="r">Bereik ${esc(p.cmpLabel)}</th><th class="r">Verschil</th>` : ''}<th class="r">Interacties</th><th class="r">Eng. rate</th></tr></thead>
      <tbody>${locRows.map((r) => rowHtml(r.l.short, r.l.color, r.t, r.c, r.f)).join('')}
      ${location === 'alle' && shown.length > 1 ? rowHtml('Totaal', '', tot, totC, totFol, true) : ''}</tbody></table></div>`;

  // ---------- beste momenten (afgelopen 12 maanden) ----------
  const last12 = monthRange(addMonths(now, -11), now);
  const moments = bestMoments(postsIn(data.posts, { ...sel, months: last12, bron }));
  const maxAvg = Math.max(1, ...moments.flat().filter((c) => c.n >= 5).map((c) => c.avg));
  const heat = moments.map((row, d) => `<span class="hm-day">${WEEKDAYS[d]}</span>${row.map((c, s) => {
    const label = `${WEEKDAYS[d]} ${SLOTS[s].label.toLowerCase()}: ${c.n ? `gemiddeld ${nl(c.avg)} bereik, ${c.n} posts` : 'geen posts'}`;
    if (!c.n) return `<div class="hm-cell none" title="${esc(label)}">–</div>`;
    const txt = c.avg >= 1000 ? `${nl(c.avg / 1000, 1)}k` : nl(c.avg);
    if (c.n < 5) return `<div class="hm-cell weak" title="${esc(label)}">${txt}</div>`;
    const t = Math.min(1, c.avg / maxAvg);
    return `<div class="hm-cell" title="${esc(label)}" style="background:rgba(200,40,60,${(0.12 + t * 0.78).toFixed(2)});color:${t > 0.55 ? '#FFFFFF' : '#2B1E3F'}">${txt}</div>`;
  }).join('')}`).join('');

  // ---------- wat werkt per soort post ----------
  const cur = postsIn(data.posts, { ...sel, months: p.months, bron });
  const prev = p.cmpOn ? postsIn(data.posts, { ...sel, months: p.cmonths, bron }) : [];
  const types = byType(cur);
  const maxT = Math.max(1, ...types.map((t) => t.avgReach));
  const typeRows = types.length ? types.map((t) => `<div class="type-row">
      <span class="b">${esc(TYPE_PLURAL[t.type] || t.label)} <span class="muted n">· ${t.count}</span></span>
      <div class="hbar"><div style="width:${((t.avgReach / maxT) * 100).toFixed(1)}%"></div></div>
      <span class="r b">${nl(t.avgReach)}</span></div>`).join('') : '<p class="empty">Geen posts in deze periode.</p>';
  const stored = p.months.length === 1 && bron === 'alle' && platform === 'samen'
    ? data.summaries.find((s) => s.month.slice(0, 7) === p.tot && s.location_key === location && s.screen === 'overzicht') : null;
  const bullets = stored ? stored.bullets : autoInsights({ posts: cur, prevPosts: prev, location, screen: 'overzicht' });

  // ---------- download ----------
  const make = () => {
    const per = (r, name, t, c, f) => ({ Locatie: name, Volgers: f.total, Posts: t.posts, Weergaven: unk ? null : t.views, [`Bereik ${p.label}`]: t.reach,
      ...(p.cmpOn ? { [`Bereik ${p.cmpLabel}`]: c?.any ? c.p.reach : null, 'Verschil %': c?.any && c.p.reach ? Math.round(((c.c.reach - c.p.reach) / c.p.reach) * 1000) / 10 : null } : {}),
      Interacties: unk ? null : t.interactions, 'Engagement rate %': unk || t.er === null ? null : Math.round(t.er * 10000) / 100 });
    const kRow = (label, v, c) => ({ Cijfer: label, [p.label]: v, ...(p.cmpOn ? { [p.cmpLabel]: c } : {}) });
    return {
      filename: `data-overzicht ${p.label}.xlsx`,
      melding: `Gedownload: data-overzicht ${p.label} (Excel).`,
      sheets: [
        { name: 'Kerncijfers', rows: [
          kRow('Volgers', fol.total, folC?.total ?? null), kRow('Weergaven', unk ? null : k.views, unk ? null : cv('views')),
          kRow('Bereik', k.reach, cv('reach')), kRow('Interacties', unk ? null : k.interactions, unk ? null : cv('interactions')),
          kRow('Engagement rate %', unk || k.er === null ? null : Math.round(k.er * 10000) / 100, unk || cv('er') === null ? null : Math.round(cv('er') * 10000) / 100),
          { Cijfer: `Filters: ${location === 'alle' ? 'alle locaties' : loc(location).name} · ${platform === 'samen' ? 'Facebook en Instagram' : PLATFORM_LABEL[platform]} · ${BRON.find(([b]) => b === bron)[1]}` }
        ] },
        { name: 'Per locatie', rows: [...locRows.map((r) => per(r, r.l.name, r.t, r.c, r.f)), ...(location === 'alle' && shown.length > 1 ? [per(null, 'Totaal', tot, totC, totFol)] : [])] },
        { name: 'Bereik per maand', rows: barMonths.map((m, i) => ({ Maand: m, Bereik: reach[i] })) },
        { name: 'Volgers', rows: MON.map((mName, i) => ({ Maand: mName, [`Volgers ${y1}`]: f1[i], [`Volgers ${y2}`]: f2[i] })) }
      ]
    };
  };

  // ---------- melding bron ----------
  const srcNote = bron === 'alle' ? '' : `<div role="note" class="note">${esc(bron === 'organisch'
    ? 'Alleen organisch: weergaven, interacties en posts zonder advertenties. Bereik kan Meta niet splitsen, dat blijft het totaal.'
    : 'Alleen advertenties: betaalde weergaven, interacties en advertentieposts. Bereik kan Meta niet splitsen, dat blijft het totaal. Uitgaven en kosten staan op het tabblad Advertenties.')}${unk
    ? ' De splitsing organisch/betaald is nog niet opgehaald; weergaven en interacties staan daarom op “–” tot de nieuwe ophaalronde draait.' : ''}</div>`;

  return `
  <section aria-label="Filters" class="filterblock">
    ${PeriodePicker(p, { compare: true })}
    <div class="frow">
      ${Segment({ label: 'Platform', key: 'p', options: [['samen', 'Beide'], ['facebook', 'Facebook'], ['instagram', 'Instagram']], current: platform })}
      ${Segment({ label: 'Organisch en advertenties', key: 'bron', options: BRON, current: bron })}
      <span class="spacer"></span>
      ${DownloadKnop({ id: 'data', make })}
    </div>
    ${LocatieChips({ locations: allowed, current: location })}
  </section>
  ${srcNote}

  <section aria-label="Kerncijfers" class="kpi-grid">${kpis}</section>

  <section class="grid2">
    <div class="card">
      <div class="card-head"><h2>Bereik per maand</h2>${legend}</div>
      ${Staafgrafiek({ bars, groups, ariaLabel: `Bereik per maand van ${shortMonth(FIRST_MONTH)} tot en met ${shortMonth(now)}` })}
      ${sumBox}
    </div>
    <div class="card">
      <div class="card-head"><h2>Verloop volgers</h2><span class="small muted">${esc(scopeText)} · eind van de maand</span></div>
      <div class="legend"><span><span class="ln" style="background:${C_CMP}"></span>${y1}</span><span><span class="ln" style="background:${C_MAIN}"></span>${y2}</span></div>
      ${Lijngrafiek({ series: [{ name: String(y1), color: C_CMP, values: f1 }, { name: String(y2), color: C_MAIN, values: f2 }], xLabels: MON, ariaLabel: `Volgers per maand in ${y1} en ${y2}` })}
      <p class="small muted">${esc(folSentence)}Dit overzicht toont altijd ${y1} en ${y2} en volgt platform en locaties, niet de periode.</p>
      <div class="scrollbox"><table class="dtable small-t">
        <thead><tr><th>Maand</th><th class="r">${y1}</th><th class="r">${y2}</th><th class="r">Verschil</th><th class="r">Groei %</th></tr></thead>
        <tbody>${folRows}</tbody></table></div>
    </div>
  </section>

  <section class="card">
    <div class="card-head"><h2>Per locatie</h2><span class="small muted">${esc(p.label)}${p.cmpOn ? ` vergeleken met ${esc(p.cmpLabel)}` : ''}</span></div>
    ${locTable}
  </section>

  <section class="grid2 start">
    <div class="card">
      <div class="card-head"><h2>Beste momenten om te posten</h2><span class="small muted">${esc(location === 'alle' ? 'Alle locaties' : loc(location).name)} · afgelopen 12 maanden</span></div>
      <div class="heat"><span></span>${SLOTS.map((s) => `<span class="hm-head">${s.label}</span>`).join('')}${heat}</div>
      <p class="small muted">Gemiddeld bereik per post. Vakjes met een stippelrand: minder dan 5 posts, nog niet betrouwbaar.</p>
    </div>
    <div class="card">
      <div class="card-head"><h2>Wat werkt per soort post</h2><span class="small muted">${esc(p.label)} · gem. bereik per post</span></div>
      ${typeRows}
      <div class="insights"><h3>Wat viel op</h3>
        ${bullets.length ? `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '<p class="small muted">Nog niet genoeg gegevens.</p>'}</div>
    </div>
  </section>`;
}
