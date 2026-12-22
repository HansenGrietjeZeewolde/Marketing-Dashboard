// =====================================================================
// Scherm: Data-overzicht (ontwerp: ontwerp/portaalstijl/PDef-Main.dc.html)
// Volgorde: filterblok · melding bron · kerncijfers · bereik per maand +
// verloop volgers · per locatie · beste momenten + wat werkt per soort post.
// Rekenwerk staat in data.js; hier alleen de weergave.
// =====================================================================
import {
  loc, followers, comparableKpis, comparableFollowers, firstFollowerMonth, periodKpis, postsIn, monthlyReach, followerSeries,
  bestMoments, WEEKDAYS, SLOTS, byType, TYPE_PLURAL, PLATFORM_LABEL, BASIS_LABEL, interactionsNote, autoInsights
} from '../data.js';
import { parsePeriode, PeriodePicker, FIRST_MONTH, MON, MAAND, monthRange, addMonths, currentMonth, shortMonth } from '../components/periode.js';
import { LocatieChips, Segment } from '../components/keuze.js';
import { KpiKaart } from '../components/kpi.js';
import { Staafgrafiek, Lijngrafiek } from '../components/grafiek.js';
import { DownloadKnop } from '../components/download.js';
import { esc, nl, pct, deltaPct, deltaAbs, deltaPt, badge } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'bb', 'hbvp'];   // volgorde zoals in het ontwerp
const C_MAIN = '#C8283C', C_CMP = '#F4A27E', C_REST = '#D8D0E6';
// Verloop volgers bij "Beide": een lijn per platform; het vorige jaar gestippeld en lichter.
const C_PLAT = { facebook: ['#2F6FB0', '#9DBCE0'], instagram: ['#A63D8C', '#DDA8D0'] };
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
  const k = periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, ...sel, months: p.months, bron });
  const kc = p.cmpOn ? periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, ...sel, months: p.cmonths, bron }) : null;
  const cmp = kc ? comparableKpis(k, kc) : null;
  const fol = followers(data.accountMonthly, { ...sel, month: p.tot });
  // Vergelijking volgers: alleen accounts met een stand in beide maanden.
  const folC = p.cmpOn ? comparableFollowers(data.accountMonthly, { ...sel, month: p.tot, cmpMonth: p.ctot }) : null;
  const platNames = (list) => list.map((x) => PLATFORM_LABEL[x]).join(' en ');
  const unk = k.unsplit;
  const cmpLbl = p.cmpOn ? p.cmpLabel + (cmp?.partial ? ' (deels)' : '') : '';
  const cv = (m) => (cmp && cmp.any ? cmp.p[m] : null);
  const dd = (m) => (cmp && cmp.any ? deltaPct(cmp.c[m], cmp.p[m]) : { text: '', dir: 'none' });
  const folNote = [
    platform === 'samen' && fol.missingPlatforms.length ? `Zonder ${fol.missingPlatforms.map((x) => PLATFORM_LABEL[x]).join(' en ')} (nog geen stand)` : '',
    fol.estimated ? 'teruggerekend vanaf vandaag' : '',
    folC?.partial ? `vergelijking alleen ${platform === 'samen' && folC.platforms.length === 1 ? platNames(folC.platforms) : 'accounts met een stand in beide maanden'}` : '',
    fol.total !== null ? `eind ${shortMonth(p.tot)}` : 'Komt binnen via de Meta-koppeling'
  ].filter(Boolean).join(' · ');
  const reachNote = [BASIS_LABEL[k.basis], bron === 'alle' ? '' : 'inclusief advertenties, want Meta kan bereik niet splitsen'].filter(Boolean).join('; ');
  const intLabel = platform === 'facebook' && bron !== 'advertenties' ? 'Interacties (berekend)' : 'Interacties';
  const intNote = bron === 'advertenties' ? 'Volgens de advertentiecijfers van Meta'
    : bron === 'organisch' && platform !== 'instagram' ? 'Facebook-interacties zijn niet te splitsen in organisch en betaald'
    : k.interactions === null ? 'Meta levert niet voor alle gekozen maanden en accounts interacties' : interactionsNote(platform);
  const erLabel = platform === 'samen' ? 'Engagement rate (Instagram)' : 'Engagement rate';
  const erNote = platform === 'facebook' ? 'Niet te berekenen: het interactiecijfer van Facebook is onvolledig'
    : bron !== 'alle' ? 'Niet te berekenen: bereik is niet te splitsen'
    : k.er === null ? 'Interacties en bereik zijn niet voor alle gekozen maanden bekend' : 'Interacties ÷ bereik, alleen Instagram';
  const kpis = [
    KpiKaart({ label: 'Volgers', value: nl(fol.total), cmpLabel: p.cmpOn ? shortMonth(p.ctot) + (folC?.partial ? ' (deels)' : '') : '', cmpValue: nl(folC?.p),
      delta: folC?.any ? deltaAbs(folC.c, folC.p) : { text: '', dir: 'none' }, note: folNote }),
    KpiKaart({ label: 'Weergaven', value: unk ? '–' : nl(k.views), cmpLabel: cmpLbl, cmpValue: unk ? '–' : nl(cv('views')), delta: unk ? {} : dd('views'), note: `${nl(k.posts)} posts` }),
    KpiKaart({ label: 'Bereik', value: nl(k.reach), cmpLabel: cmpLbl, cmpValue: nl(cv('reach')), delta: dd('reach'), note: reachNote }),
    KpiKaart({ label: intLabel, value: unk ? '–' : nl(k.interactions), cmpLabel: cmpLbl, cmpValue: unk ? '–' : nl(cv('interactions')), delta: unk ? {} : dd('interactions'), note: intNote }),
    KpiKaart({ label: erLabel, value: unk ? '–' : pct(k.er), cmpLabel: cmpLbl, cmpValue: unk ? '–' : pct(cv('er')),
      delta: unk || !cmp?.any ? {} : deltaPt(cmp.c.er, cmp.p.er), note: erNote })
  ].join('');

  // ---------- bereik per maand ----------
  const barMonths = monthRange(FIRST_MONTH, now);
  const reach = monthlyReach(data.posts, data.accountMonthly, { ...sel, months: barMonths });
  const inMain = (m) => m >= p.van && m <= p.tot;
  const inCmp = (m) => p.cmpOn && m >= p.cvan && m <= p.ctot;
  const bars = barMonths.map((m, i) => ({
    value: reach[i], color: inMain(m) ? C_MAIN : inCmp(m) ? C_CMP : C_REST,
    name: MON[Number(m.slice(5)) - 1].slice(0, 1), title: `${shortMonth(m)}: ${reach[i] === null ? 'bereik niet bekend' : `${nl(reach[i])} bereik`}`
  }));
  const groups = [...new Set(barMonths.map((m) => m.slice(0, 4)))].map((y) => ({ label: y, span: barMonths.filter((m) => m.startsWith(y)).length }));
  // Totaal alleen als elke maand bekend is; het gemiddelde gaat over de maanden die bekend zijn.
  const range = (pred) => {
    const all = barMonths.map((m, i) => (pred(m) ? { v: reach[i] } : null)).filter(Boolean);
    const v = all.map((x) => x.v).filter((x) => x !== null);
    const t = v.reduce((a, b) => a + b, 0);
    return { t: v.length && v.length === all.length ? t : null, n: v.length, months: all.length, avg: v.length ? t / v.length : null };
  };
  const A = range(inMain), B = range(inCmp);
  const dAvg = deltaPct(A.avg, B.avg);
  const perMonth = (r) => (r.n ? `${nl(r.avg)} per maand${r.n < r.months ? ` (${r.n} van ${r.months} maanden bekend)` : ''}` : 'Niet bekend');
  const sumBox = `<div class="sumbox ${p.cmpOn ? '' : 'one'}">
      <div><span class="l">Bereik ${esc(p.label)}</span><span class="v">${nl(A.t)}</span><span class="l">${perMonth(A)}</span></div>
      ${p.cmpOn ? `<div><span class="l">Bereik ${esc(p.cmpLabel)}</span><span class="v">${nl(B.t)}</span><span class="l">${B.months ? perMonth(B) : 'Geen gegevens van vóór ' + esc(shortMonth(FIRST_MONTH))}</span></div>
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
  // Verschil per maand: alleen accounts die in beide jaren een stand hebben.
  const yoy = MON.map((_, i) => comparableFollowers(data.accountMonthly, { ...sel, month: ym(y2)[i], cmpMonth: ym(y1)[i] }));
  const only = (c) => (c.partial ? (platform === 'samen' && c.platforms.length === 1 ? ` (alleen ${platNames(c.platforms)})` : ' (deels)') : '');
  const r = yoy[ri];
  const folSentence = r.any && f2[ri] !== null
    ? `${MAAND[ri][0].toUpperCase()}${MAAND[ri].slice(1)} ${y2} tegenover ${MAAND[ri]} ${y1}${only(r)}: ${r.c - r.p >= 0 ? '+' : '−'}${nl(Math.abs(r.c - r.p))} volgers (${deltaPct(r.c, r.p).text}). `
    : '';
  const folRows = MON.map((mName, i) => {
    const a = f1[i], b = f2[i], c = yoy[i];
    const ok = c.any && b !== null;
    const d = ok ? deltaAbs(c.c, c.p).text : '–';
    const g = ok ? deltaPct(c.c, c.p).text : '–';
    return `<tr><td class="b">${mName}</td><td class="r">${nl(a)}</td><td class="r b">${nl(b)}</td><td class="r muted">${d}${ok && c.partial ? '*' : ''}</td><td class="r muted">${g}</td></tr>`;
  }).join('');
  const folStar = yoy.some((c, i) => c.any && c.partial && f2[i] !== null);
  // Lijnen: bij "Beide" per platform, anders per jaar.
  const platsShown = platform === 'samen' ? ['facebook', 'instagram'] : [platform];
  const firstSeen = Object.fromEntries(platsShown.map((pl) => [pl, firstFollowerMonth(data.accountMonthly, { location, platform: pl })]));
  const lateNote = platsShown.filter((pl) => firstSeen[pl] && firstSeen[pl] > `${y1}-01`)
    .map((pl) => `${PLATFORM_LABEL[pl]}-volgers zijn bekend vanaf ${MAAND[Number(firstSeen[pl].slice(5)) - 1]} ${firstSeen[pl].slice(0, 4)}.`).join(' ');
  const folSeries = platform === 'samen'
    ? platsShown.flatMap((pl) => [y1, y2].map((y) => {
      const ms = ym(y);
      const values = followerSeries(data.accountMonthly, { location, platform: pl, months: ms }).map((v, i) => (ms[i] <= now ? v : null));
      return { name: `${PLATFORM_LABEL[pl]} ${y}`, color: C_PLAT[pl][y === y2 ? 0 : 1], dash: y === y1, values };
    })).filter((x) => x.values.some((v) => v !== null))
    : [{ name: String(y1), color: C_CMP, values: f1 }, { name: String(y2), color: C_MAIN, values: f2 }];
  const folLegend = folSeries.map((x) => `<span><span class="ln${x.dash ? ' dash' : ''}" style="${x.dash ? `border-color:${x.color}` : `background:${x.color}`}"></span>${esc(x.name)}</span>`).join('');
  const scopeText = `${platform === 'samen' ? 'Facebook en Instagram' : PLATFORM_LABEL[platform]}, ${location === 'alle' ? `${allowed.length} locaties` : loc(location).short}`;

  // ---------- per locatie ----------
  const shown = location === 'alle' ? allowed : allowed.filter((l) => l.id === location);
  const locRows = shown.map((l) => {
    const s = { location: l.id, platform };
    const t = periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, ...s, months: p.months, bron });
    const tc = p.cmpOn ? periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, ...s, months: p.cmonths, bron }) : null;
    const c = tc ? comparableKpis(t, tc) : null;
    const f = followers(data.accountMonthly, { ...s, month: p.tot });
    return { l, t, c, f };
  });
  const tot = periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, location: 'alle', platform, months: p.months, bron });
  const totC = p.cmpOn ? comparableKpis(tot, periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, location: 'alle', platform, months: p.cmonths, bron })) : null;
  const totFol = followers(data.accountMonthly, { location: 'alle', platform, month: p.tot });
  const cell = (v, cls = '') => `<td class="r ${cls}">${v}</td>`;
  const rowHtml = (name, color, t, c, f, total = false) => `<tr class="${total ? 'total' : ''}">
      <td class="b">${color ? `<span class="locname"><span class="dot" style="background:${color}" aria-hidden="true"></span>${esc(name)}</span>` : esc(name)}</td>
      ${cell(nl(f.total))}${cell(nl(t.posts))}${cell(unk ? '–' : nl(t.views))}${cell(nl(t.reach), 'b')}
      ${p.cmpOn ? cell(c?.any ? nl(c.p.reach) : '–', 'muted') + cell(c?.any ? badge(deltaPct(c.c.reach, c.p.reach)) : '–') : ''}
      ${cell(unk ? '–' : nl(t.interactions))}${cell(unk ? '–' : pct(t.er))}</tr>`;
  const locTable = `<div class="scroll"><table class="dtable" style="min-width:860px">
      <thead><tr><th>Locatie</th><th class="r">Volgers</th><th class="r">Posts</th><th class="r">Weergaven</th><th class="r">Bereik ${esc(p.label)}</th>
      ${p.cmpOn ? `<th class="r">Bereik ${esc(p.cmpLabel)}</th><th class="r">Verschil</th>` : ''}<th class="r">${intLabel}</th><th class="r">${platform === 'samen' ? 'Eng. rate (Instagram)' : 'Eng. rate'}</th></tr></thead>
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
  const types = byType(cur);
  const maxT = Math.max(1, ...types.map((t) => t.avgReach));
  const typeRows = types.length ? types.map((t) => `<div class="type-row">
      <span class="b">${esc(TYPE_PLURAL[t.type] || t.label)} <span class="muted n">· ${t.count}</span></span>
      <div class="hbar"><div style="width:${((t.avgReach / maxT) * 100).toFixed(1)}%"></div></div>
      <span class="r b">${nl(t.avgReach)}</span></div>`).join('') : '<p class="empty">Geen posts in deze periode.</p>';
  const stored = p.months.length === 1 && bron === 'alle' && platform === 'samen'
    ? data.summaries.find((s) => s.month.slice(0, 7) === p.tot && s.location_key === location && s.screen === 'overzicht') : null;
  const bullets = stored ? stored.bullets : autoInsights({
    posts: cur, locations: location === 'alle' ? locRows.map((r) => ({ name: r.l.name, k: r.t })) : [], total: tot, cmp, cmpLabel: p.cmpLabel });

  // ---------- download ----------
  const make = () => {
    const per = (r, name, t, c, f) => ({ Locatie: name, Volgers: f.total, Posts: t.posts, Weergaven: unk ? null : t.views, [`Bereik ${p.label}`]: t.reach,
      ...(p.cmpOn ? { [`Bereik ${p.cmpLabel}`]: c?.any ? c.p.reach : null, 'Verschil %': c?.any && c.p.reach ? Math.round(((c.c.reach - c.p.reach) / c.p.reach) * 1000) / 10 : null } : {}),
      [intLabel]: unk ? null : t.interactions, [`${erLabel} %`]: unk || t.er === null ? null : Math.round(t.er * 10000) / 100 });
    const kRow = (label, v, c) => ({ Cijfer: label, [p.label]: v, ...(p.cmpOn ? { [p.cmpLabel]: c } : {}) });
    return {
      filename: `data-overzicht ${p.label}.xlsx`,
      melding: `Gedownload: data-overzicht ${p.label} (Excel).`,
      sheets: [
        { name: 'Kerncijfers', rows: [
          kRow('Volgers', fol.total, folC?.p ?? null), kRow('Weergaven', unk ? null : k.views, unk ? null : cv('views')),
          kRow('Bereik', k.reach, cv('reach')), kRow(intLabel, unk ? null : k.interactions, unk ? null : cv('interactions')),
          kRow(`${erLabel} %`, unk || k.er === null ? null : Math.round(k.er * 10000) / 100, unk || cv('er') === null ? null : Math.round(cv('er') * 10000) / 100),
          { Cijfer: `Filters: ${location === 'alle' ? 'alle locaties' : loc(location).name} · ${platform === 'samen' ? 'Facebook en Instagram' : PLATFORM_LABEL[platform]} · ${BRON.find(([b]) => b === bron)[1]}` },
          { Cijfer: `Bereik: ${reachNote}` }, { Cijfer: `${intLabel}: ${intNote}` }, { Cijfer: `${erLabel}: ${erNote}` }
        ] },
        { name: 'Per locatie', rows: [...locRows.map((r) => per(r, r.l.name, r.t, r.c, r.f)), ...(location === 'alle' && shown.length > 1 ? [per(null, 'Totaal', tot, totC, totFol)] : [])] },
        { name: 'Bereik per maand', rows: barMonths.map((m, i) => ({ Maand: m, Bereik: reach[i] })) },
        { name: 'Volgers', rows: MON.map((mName, i) => ({ Maand: mName, [`Volgers ${y1}`]: f1[i], [`Volgers ${y2}`]: f2[i] })) }
      ]
    };
  };

  // ---------- melding bron ----------
  const srcNote = bron === 'alle' ? '' : `<div role="note" class="note">${esc(bron === 'organisch'
    ? 'Organisch: weergaven en interacties van het hele account min wat de advertenties in diezelfde maand opleverden (minimaal 0). Voor Facebook-interacties kan dat niet, die staan op “–”. Posts: zonder advertenties. Volgers en bereik kan Meta niet splitsen, die blijven het totaal.'
    : 'Advertenties: de betaalde weergaven en interacties uit de advertentiecijfers, in de maand waarin ze vertoond zijn, en de advertentieposts. Volgers en bereik kan Meta niet splitsen, die blijven het totaal. Uitgaven en kosten staan op het tabblad Advertenties.')}${unk
    ? ' De advertentiecijfers konden niet geladen worden; weergaven en interacties staan daarom op “–”.' : ''}</div>`;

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
      <p class="small muted">Uniek bereik per kalendermaand${platform === 'samen' || location === 'alle' ? ', opgeteld over ' + [platform === 'samen' ? 'platforms' : '', location === 'alle' ? 'locaties' : ''].filter(Boolean).join(' en ') : ''}. Wie in meer maanden${platform === 'samen' || location === 'alle' ? ', locaties of platforms' : ''} bereikt is, telt vaker mee. Zonder staaf: niet door Meta geleverd (Facebook vanaf mei 2025).</p>
    </div>
    <div class="card">
      <div class="card-head"><h2>Verloop volgers</h2><span class="small muted">${esc(scopeText)} · eind van de maand</span></div>
      <div class="legend">${folLegend}</div>
      ${Lijngrafiek({ series: folSeries, xLabels: MON, ariaLabel: `Volgers per maand in ${y1} en ${y2}${platform === 'samen' ? ', Facebook en Instagram apart' : ''}` })}
      ${lateNote ? `<p class="small" style="margin:0"><b>${esc(lateNote)}</b></p>` : ''}
      <p class="small muted">${esc(folSentence)}Dit overzicht toont altijd ${y1} en ${y2} en volgt platform en locaties, niet de periode.${folStar ? ' * Verschil alleen over accounts die in beide jaren een stand hebben.' : ''}</p>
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
