// =====================================================================
// Scherm: Data-overzicht (ontwerp: ontwerp/portaalstijl/PDef-Main.dc.html)
// Volgorde: filterblok · melding bron · kerncijfers · bereik per maand +
// verloop volgers · per locatie · beste momenten + wat werkt per soort post.
// Rekenwerk staat in data.js; hier alleen de weergave.
// =====================================================================
import {
  loc, followers, comparableKpis, comparableFollowers, forecast, periodKpis, postsIn, monthlyReach, followerSeries,
  bestMoments, WEEKDAYS, SLOTS, byType, isAdPost, groupAds, TYPE_PLURAL, PLATFORM_LABEL, BASIS_LABEL, interactionsNote, hasRecount, autoInsights
} from '../data.js';
import { BEGIN, beginTekst } from '../begindata.js';
import { ADVERTENTIES_AAN } from '../config.js';
import { parsePeriode, PeriodePicker, FIRST_MONTH, MON, MAAND, monthRange, addMonths, currentMonth, shortMonth } from '../components/periode.js';
import { LocatieChips, Segment } from '../components/keuze.js';
import { KpiKaart, LopendeBalk } from '../components/kpi.js';
import { Staafgrafiek, Lijngrafiek } from '../components/grafiek.js';
import { DownloadKnop } from '../components/download.js';
import { esc, nl, pct, deltaPct, deltaAbs, deltaPt, badge } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'bb', 'hbvp'];   // volgorde zoals in het ontwerp
const C_MAIN = '#C8283C', C_CMP = '#F4A27E', C_REST = '#D8D0E6';
// Verloop volgers bij "Beide": een lijn per platform; het vorige jaar gestippeld en lichter.
const C_PLAT = { facebook: ['#2F6FB0', '#9DBCE0'], instagram: ['#A63D8C', '#DDA8D0'] };
const BRON = [['alle', 'Organisch + advertenties'], ['organisch', 'Organisch'], ['advertenties', 'Advertenties']];
// Staan de advertenties uit, dan is alleen het totaal te kiezen: de splitsing gebruikt dezelfde cijfers.
const BRON_KNOPPEN = ADVERTENTIES_AAN ? BRON : BRON.map(([k, l]) => (k === 'alle' ? [k, l] : [k, l, 'binnenkort']));

export function readDataState(query) {
  return {
    p: parsePeriode(query, { compare: true }),
    platform: ['samen', 'facebook', 'instagram'].includes(query.get('p')) ? query.get('p') : 'samen',
    bron: ADVERTENTIES_AAN && BRON.some(([k]) => k === query.get('bron')) ? query.get('bron') : 'alle'
  };
}

export function renderData({ data, location, query }) {
  const { p, platform, bron } = readDataState(query);
  const now = currentMonth();
  const allowed = ORDER.filter((id) => data.allowed.includes(id)).map(loc);
  const sel = { location, platform };

  // ---------- lopende maand ----------
  // Zit de lopende maand in de periode, dan telt de vergelijking over dezelfde dagen.
  const running = p.tot === now;
  const runMonth = MAAND[Number(now.slice(5)) - 1];
  const year = p.vgl === 'jaar';
  const kpisOf = (s, months, sameDays = null) => periodKpis(data.posts, data.accountMonthly, { paid: data.adPaid, ...s, months, bron, sameDays });
  // De vergelijking voor een selectie: [nu, vergelijking] → comparableKpis.
  const compare = (s, k) => {
    if (!p.cmpOn) return null;
    const days = Math.max(0, ...k.parts.map((x) => x.full_days || 0));
    return comparableKpis(k, kpisOf(s, p.cmonths, running ? { month: p.ctot, days, index: data.days } : null), { year });
  };

  // ---------- kerncijfers ----------
  const k = kpisOf(sel, p.months);
  const kc = p.cmpOn ? kpisOf(sel, p.cmonths) : null;
  const cmp = compare(sel, k);
  const fullDays = running ? Math.max(0, ...k.parts.map((x) => x.full_days || 0)) : 0;
  const mShort = (m) => MON[Number(m.slice(5)) - 1];
  // "1 – 22 nov 2026" of "jul – 22 sep 2026": de vergelijking stopt op dezelfde dag.
  const cutLabel = (van, tot) => `${van === tot ? '1' : van.slice(0, 4) === tot.slice(0, 4) ? mShort(van) : shortMonth(van)} – ${fullDays} ${shortMonth(tot)}`;
  const fol = followers(data.accountMonthly, { ...sel, month: p.tot });
  // Vergelijking volgers: alleen accounts met een stand in beide maanden.
  const folC = p.cmpOn ? comparableFollowers(data.accountMonthly, { ...sel, month: p.tot, cmpMonth: p.ctot }) : null;
  const unk = k.unsplit;
  const folScope = (c) => (!c?.partial ? '' : c.platforms.length === 1 && platform === 'samen' ? `alleen ${PLATFORM_LABEL[c.platforms[0]]}` : 'alleen accounts met een stand in beide maanden');
  // Een tegel met vergelijking: gaat die maar over een deel, dan staan de twee getallen van dat deel er allebei.
  const cmpOf = (m, fmt, deltaOf) => {
    if (!cmp || unk) return {};
    const cut = running && m === 'views';
    if (cmp.p[m] === null) return running && m !== 'views' ? {} : { cmpLabel: p.cmpLabel, cmpValue: '–' };
    return { cmpLabel: cut ? cutLabel(p.cvan, p.ctot) : p.cmpLabel, cmpValue: fmt(cmp.p[m]), delta: deltaOf(cmp.c[m], cmp.p[m]),
      cmpScope: cmp.scope[m], cmpNow: fmt(cmp.c[m]), nowLabel: cut ? cutLabel(p.van, p.tot) : p.label };
  };
  const begin = (m, months = [...p.months, ...(p.cmpOn ? p.cmonths : [])]) => beginTekst(m, platform, months);
  // Advertenties tellen niet als post; varianten van dezelfde advertentie zijn er samen één.
  const inPeriod = postsIn(data.posts, { ...sel, months: p.months, bron });
  const nAds = ADVERTENTIES_AAN ? groupAds(inPeriod.filter(isAdPost)).length : 0;
  const adsText = `${nl(nAds)} ${nAds === 1 ? 'advertentie' : 'advertenties'}`;
  const postNote = bron === 'advertenties' ? adsText : `${nl(k.posts)} ${k.posts === 1 ? 'post' : 'posts'}${bron === 'alle' && nAds ? ` · ${adsText}` : ''}${bron === 'alle' ? ' · betaalde weergaven tellen mee' : ''}`;
  // Ontbreekt een kanaal omdat het toen nog niet bekend was, dan zegt de begindatum dat al.
  const folMissing = platform === 'samen' ? fol.missingPlatforms.filter((x) => p.tot >= BEGIN[x].followers) : [];
  const folNote = [
    folMissing.length ? `Zonder ${folMissing.map((x) => PLATFORM_LABEL[x]).join(' en ')} (nog geen stand)` : '',
    fol.estimated ? 'teruggerekend vanaf vandaag' : '',
    fol.total !== null ? (running ? 'laatste stand' : `eind ${shortMonth(p.tot)}`) : 'Komt binnen via de Meta-koppeling'
  ].filter(Boolean).join(' · ');
  const loopt = running ? ' · maand loopt nog' : '';
  const reachNote = bron === 'alle' || k.reach === null ? BASIS_LABEL[k.basis] : 'Totaal: Meta kan bereik niet splitsen';
  const erNote = platform !== 'instagram' ? 'Alleen bij Instagram' : bron === 'alle' ? `Interacties ÷ bereik${loopt}` : 'Niet te splitsen: Meta geeft alleen het totale bereik';
  const intNote = bron === 'advertenties' ? 'Uit de advertentiecijfers'
    : platform !== 'instagram' && k.interactions === null ? (bron === 'organisch' ? 'Facebook is niet te splitsen; kies Instagram' : 'Facebook is niet voor elke maand bekend; kies Instagram')
      : interactionsNote(platform, hasRecount(data.monthTotals), Boolean(cmp && cmp.p.interactions !== null));
  // Alleen de lopende maand gekozen: balk met de verwachting, vanaf 7 volledige dagen.
  const onlyRunning = running && p.van === p.tot && bron === 'alle';
  const loop = (m) => {
    if (onlyRunning && k[m] === null) return '<span class="kpi-note">Maand loopt nog · nog niet voor elk account een volledige dag bekend</span>';
    const f = onlyRunning ? forecast(k, m, now) : null;
    if (!f) return '';
    if (f.expected !== undefined) return LopendeBalk({ ...f, until: `${f.days} ${mShort(now)}` });
    return `<span class="kpi-note">${esc(f.reason === 'kort' ? 'Maand loopt nog · verwachting vanaf 7 volledige dagen' : 'Maand loopt nog · nog geen verwachting: van Facebook is niet bekend t/m welke dag dit cijfer loopt')}</span>`;
  };
  const kpis = [
    KpiKaart({ label: 'Volgers', value: nl(fol.total), ...(p.cmpOn ? { cmpLabel: shortMonth(p.ctot), cmpValue: nl(folC?.p), cmpScope: folScope(folC), cmpNow: nl(folC?.c), nowLabel: shortMonth(p.tot) } : {}),
      delta: folC?.any ? deltaAbs(folC.c, folC.p) : { text: '', dir: 'none' }, note: folNote, start: begin('followers', [p.tot, ...(p.cmpOn ? [p.ctot] : [])]) }),
    KpiKaart({ label: 'Weergaven', value: unk ? '–' : nl(k.views), ...cmpOf('views', nl, deltaPct), extra: loop('views'), note: postNote + (running && !onlyRunning && fullDays ? ` · t/m ${fullDays} ${mShort(now)}` : ''), start: begin('views') }),
    KpiKaart({ label: 'Bereik', value: nl(k.reach), ...cmpOf('reach', nl, deltaPct), extra: running ? '<span class="kpi-note"><b>Maand loopt nog</b></span>' : '', note: reachNote, start: begin('reach') }),
    KpiKaart({ label: 'Interacties', value: unk ? '–' : nl(k.interactions), ...(k.approx && cmp?.p.interactions == null ? {} : cmpOf('interactions', nl, deltaPct)), extra: loop('interactions'), note: intNote + (running && !onlyRunning ? loopt : ''), start: begin('interactions') }),
    KpiKaart({ label: 'Engagement rate', value: unk ? '–' : pct(k.er), ...(platform === 'instagram' ? cmpOf('er', pct, deltaPt) : {}), note: erNote })
  ].join('');

  // ---------- bereik per maand ----------
  const barMonths = monthRange(FIRST_MONTH, now);
  const reach = monthlyReach(data.posts, data.accountMonthly, { ...sel, months: barMonths });
  const inMain = (m) => m >= p.van && m <= p.tot;
  const inCmp = (m) => p.cmpOn && m >= p.cvan && m <= p.ctot;
  const bars = barMonths.map((m, i) => ({
    value: reach[i], color: inMain(m) ? C_MAIN : inCmp(m) ? C_CMP : C_REST,
    name: MON[Number(m.slice(5)) - 1].slice(0, 1), title: `${shortMonth(m)}: ${reach[i] === null ? 'bereik niet bekend' : `${nl(reach[i])} bereik`}${m === now ? ' (maand loopt nog)' : ''}`
  }));
  const groups = [...new Set(barMonths.map((m) => m.slice(0, 4)))].map((y) => ({ label: y, span: barMonths.filter((m) => m.startsWith(y)).length }));
  // Zelfde totalen als de tegel: onbekend zodra een maand ontbreekt.
  const nA = p.months.length, nB = p.cmpOn ? p.cmonths.length : 0;
  const totB = kc?.reach ?? null;
  // Beide perioden zijn even lang, dus het verschil in totaal is ook het verschil per maand.
  const dAvg = cmp && cmp.c.reach !== null ? deltaPct(cmp.c.reach, cmp.p.reach) : { text: '', dir: 'none' };
  const dNote = running && !dAvg.text ? `${runMonth} loopt nog` : cmp?.scope.reach ? `${cmp.scope.reach}: ${nl(cmp.c.reach)} tegenover ${nl(cmp.p.reach)}` : 'Gemiddeld per maand';
  const missing = (months) => { const n = months.filter((m) => reach[barMonths.indexOf(m)] == null).length; return n ? `Van ${n} van de ${months.length} ${months.length === 1 ? 'maand' : 'maanden'} niet bekend` : ''; };
  const sumBox = `<div class="sumbox ${p.cmpOn ? '' : 'one'}">
      <div><span class="l">Bereik ${esc(p.label)}</span><span class="v">${nl(k.reach)}</span><span class="l">${k.reach === null ? missing(p.months) : running ? 'maand loopt nog' : nl(k.reach / nA) + ' per maand'}</span></div>
      ${p.cmpOn ? `<div><span class="l">Bereik ${esc(p.cmpLabel)}</span><span class="v">${nl(totB)}</span><span class="l">${totB === null ? missing(p.cmonths) : nl(totB / nB) + ' per maand'}</span></div>
      <div><span class="l">Verschil per maand</span><span class="v ${dAvg.dir}">${dAvg.text || '–'}</span><span class="l">${esc(dNote.charAt(0).toUpperCase() + dNote.slice(1))}</span></div>` : ''}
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
  const r = yoy[ri];
  const folSentence = r.any && f2[ri] !== null
    ? `${MAAND[ri][0].toUpperCase()}${MAAND[ri].slice(1)} ${y2} tegenover ${MAAND[ri]} ${y1}${folScope(r) ? ` (${folScope(r)})` : ''}: ${nl(r.c)} tegen ${nl(r.p)}, ${r.c - r.p >= 0 ? '+' : '−'}${nl(Math.abs(r.c - r.p))} volgers (${deltaPct(r.c, r.p).text}). `
    : '';
  // De maand waarin een kanaal erbij komt: gemarkeerd, zodat de sprong niet op groei lijkt.
  const joins = (m) => (platform === 'samen' ? ['facebook', 'instagram'].find((pl) => BEGIN[pl].followers === m && m > FIRST_MONTH) : null);
  const joined = [...ym(y1), ...ym(y2)].filter((m) => m <= now).find(joins);
  const folRows = MON.map((mName, i) => {
    const a = f1[i], b = f2[i], c = yoy[i];
    const ok = c.any && b !== null;
    const val = (v, m) => nl(v) + (v !== null && joins(m) ? `<br><span class="erbij-tag">+ ${PLATFORM_LABEL[joins(m)]} erbij</span>` : '');
    const mark = (a !== null && joins(ym(y1)[i])) || (b !== null && joins(ym(y2)[i]));
    return `<tr${mark ? ' class="erbij"' : ''}><td class="b">${mName}</td><td class="r">${val(a, ym(y1)[i])}</td><td class="r b">${val(b, ym(y2)[i])}</td>
      <td class="r muted">${ok ? deltaAbs(c.c, c.p).text : '–'}${ok && c.partial ? `<span class="subline">${esc(folScope(c))}: ${nl(c.p)} → ${nl(c.c)}</span>` : ''}</td><td class="r muted">${ok ? deltaPct(c.c, c.p).text : '–'}</td></tr>`;
  }).join('');
  // Lijnen: bij "Beide" per platform, anders per jaar.
  const platsShown = platform === 'samen' ? ['facebook', 'instagram'] : [platform];
  const lateNote = beginTekst('followers', platform, ym(y1));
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
    const t = kpisOf(s, p.months);
    const c = compare(s, t);
    const f = followers(data.accountMonthly, { ...s, month: p.tot });
    if (bron === 'advertenties') t.posts = groupAds(postsIn(data.posts, { ...s, months: p.months, bron }).filter(isAdPost)).length;
    return { l, t, c, f };
  });
  const tot = kpisOf({ location: 'alle', platform }, p.months);
  const totC = compare({ location: 'alle', platform }, tot);
  if (bron === 'advertenties') tot.posts = groupAds(postsIn(data.posts, { location: 'alle', platform, months: p.months, bron }).filter(isAdPost)).length;
  const totFol = followers(data.accountMonthly, { location: 'alle', platform, month: p.tot });
  const cell = (v, cls = '') => `<td class="r ${cls}">${v}</td>`;
  const rowHtml = (name, color, t, c, f, total = false) => `<tr class="${total ? 'total' : ''}">
      <td class="b">${color ? `<span class="locname"><span class="dot" style="background:${color}" aria-hidden="true"></span>${esc(name)}</span>` : esc(name)}</td>
      ${cell(nl(f.total))}${cell(nl(t.posts))}${cell(unk ? '–' : nl(t.views))}${cell(nl(t.reach), 'b')}
      ${p.cmpOn ? cell(nl(c?.p.reach) + (c?.scope.reach ? `<span class="subline">${esc(c.scope.reach)};<br>${esc(p.label)} was dat ${nl(c.c.reach)}</span>` : ''), 'muted') + cell(badge(deltaPct(c?.c.reach, c?.p.reach)) || '–') : ''}
      ${cell(unk ? '–' : nl(t.interactions))}${cell(unk ? '–' : pct(t.er))}</tr>`;
  const locTable = `<div class="scroll"><table class="dtable" style="min-width:860px">
      <thead><tr><th>Locatie</th><th class="r">Volgers</th><th class="r">${bron === 'advertenties' ? 'Advertenties' : 'Posts'}</th><th class="r">Weergaven</th><th class="r">Bereik ${esc(p.label)}</th>
      ${p.cmpOn ? `<th class="r">Bereik ${esc(p.cmpLabel)}</th><th class="r">Verschil</th>` : ''}<th class="r">Interacties</th><th class="r">Eng. rate</th></tr></thead>
      <tbody>${locRows.map((r) => rowHtml(r.l.short, r.l.color, r.t, r.c, r.f)).join('')}
      ${location === 'alle' && shown.length > 1 ? rowHtml('Totaal', '', tot, totC, totFol, true) : ''}</tbody></table></div>
      ${running ? `<p class="small muted">${esc(runMonth[0].toUpperCase() + runMonth.slice(1))} loopt nog: weergaven t/m ${fullDays} ${mShort(now)}.${p.cmpOn && !year ? ' Bereik is per dag niet op te tellen en wordt daarom niet vergeleken.' : ''}</p>` : ''}
      ${begin('reach') ? `<p class="start-note">${esc(begin('reach'))}</p>` : ''}`;

  // ---------- beste momenten (afgelopen 12 maanden) ----------
  const last12 = monthRange(addMonths(now, -11), now);
  const moments = bestMoments(postsIn(data.posts, { ...sel, months: last12, bron }).filter((x) => !isAdPost(x)));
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
  const cur = inPeriod.filter((x) => !isAdPost(x));
  const types = byType(cur);
  const maxT = Math.max(1, ...types.map((t) => t.avgReach));
  const typeRows = types.length ? types.map((t) => `<div class="type-row">
      <span class="b">${esc(TYPE_PLURAL[t.type] || t.label)} <span class="muted n">· ${t.count}</span></span>
      <div class="hbar"><div style="width:${((t.avgReach / maxT) * 100).toFixed(1)}%"></div></div>
      <span class="r b">${nl(t.avgReach)}</span></div>`).join('') : `<p class="empty">${bron === 'advertenties' ? 'Advertenties tellen hier niet mee.' : 'Geen posts in deze periode.'}</p>`;
  const stored = p.months.length === 1 && bron === 'alle' && platform === 'samen'
    ? data.summaries.find((s) => s.month.slice(0, 7) === p.tot && s.location_key === location && s.screen === 'overzicht') : null;
  const bullets = stored ? stored.bullets : autoInsights({ posts: cur, cmp, cmpLabel: p.cmpLabel, total: location === 'alle' ? tot : null,
    locations: location === 'alle' ? locRows.map((r) => ({ name: r.l.name, k: r.t })) : [] });

  // ---------- download ----------
  const make = () => {
    const per = (r, name, t, c, f) => ({ Locatie: name, Volgers: f.total, [bron === 'advertenties' ? 'Advertenties' : 'Posts']: t.posts, Weergaven: unk ? null : t.views, [`Bereik ${p.label}`]: t.reach,
      ...(p.cmpOn ? { [`Bereik ${p.cmpLabel}`]: c?.p.reach ?? null, 'Verschil %': c?.p.reach ? Math.round(((c.c.reach - c.p.reach) / c.p.reach) * 1000) / 10 : null } : {}),
      Interacties: unk ? null : t.interactions, 'Engagement rate %': unk || t.er === null ? null : Math.round(t.er * 10000) / 100 });
    const kRow = (label, v, c) => ({ Cijfer: label, [p.label]: v, ...(p.cmpOn ? { [p.cmpLabel]: c } : {}) });
    return {
      filename: `data-overzicht ${p.label}.xlsx`,
      melding: `Gedownload: data-overzicht ${p.label} (Excel).`,
      sheets: [
        { name: 'Kerncijfers', rows: [
          kRow('Volgers', fol.total, folC?.p ?? null), kRow('Weergaven', unk ? null : k.views, unk ? null : cmp?.p.views ?? null),
          kRow('Bereik', k.reach, cmp?.p.reach ?? null), kRow('Interacties', unk ? null : k.interactions, unk ? null : cmp?.p.interactions ?? null),
          kRow('Engagement rate %', unk || k.er === null ? null : Math.round(k.er * 10000) / 100, unk || cmp?.p.er == null ? null : Math.round(cmp.p.er * 10000) / 100),
          { Cijfer: `Interacties: ${intNote}` },
          ...(cmp ? [['Weergaven', 'views'], ['Bereik', 'reach'], ['Interacties', 'interactions'], ['Engagement rate', 'er']].filter(([, m]) => cmp.scope[m])
            .map(([l, m]) => ({ Cijfer: `Vergelijking ${l.toLowerCase()}: ${cmp.scope[m]}; nu over dat deel`, [p.label]: m === 'er' ? Math.round(cmp.c[m] * 10000) / 100 : cmp.c[m], [p.cmpLabel]: m === 'er' ? Math.round(cmp.p[m] * 10000) / 100 : cmp.p[m] })) : []),
          ...(running ? [{ Cijfer: `${runMonth} loopt nog: weergaven t/m ${fullDays} ${mShort(now)}${p.cmpOn ? ', vergeleken met dezelfde dagen' : ''}` }] : []),
          { Cijfer: 'Betaalde weergaven tellen mee in de totalen' },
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
    ? 'Organisch: weergaven en interacties van het hele account min wat de advertenties in diezelfde maand opleverden (minimaal 0). Posts: zonder advertenties. Volgers en bereik kan Meta niet splitsen, die blijven het totaal.'
    : 'Advertenties: de betaalde weergaven en interacties uit de advertentiecijfers, in de maand waarin ze vertoond zijn, en de advertentieposts. Volgers en bereik kan Meta niet splitsen, die blijven het totaal. Uitgaven en kosten staan op het tabblad Advertenties.')}${unk
    ? ' De advertentiecijfers konden niet geladen worden; weergaven en interacties staan daarom op “–”.' : ''}</div>`;

  return `
  <section aria-label="Filters" class="filterblock">
    ${PeriodePicker(p, { compare: true })}
    <div class="frow">
      ${Segment({ label: 'Platform', key: 'p', options: [['samen', 'Beide'], ['facebook', 'Facebook'], ['instagram', 'Instagram']], current: platform })}
      ${Segment({ label: 'Organisch en advertenties', key: 'bron', options: BRON_KNOPPEN, current: bron })}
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
      <div class="legend">${folLegend}</div>
      ${Lijngrafiek({ series: folSeries, xLabels: MON, ariaLabel: `Volgers per maand in ${y1} en ${y2}${platform === 'samen' ? ', Facebook en Instagram apart' : ''}` })}
      ${lateNote ? `<p class="start-note">${esc(lateNote)}</p>` : ''}
      <p class="small muted">${esc(folSentence)}Dit overzicht toont altijd ${y1} en ${y2} en volgt platform en locaties, niet de periode.${joined ? ` De sprong in ${MAAND[Number(joined.slice(5)) - 1]} ${joined.slice(0, 4)} is geen groei: vanaf dan telt ${PLATFORM_LABEL[joins(joined)]} mee.` : ''}</p>
      <div class="scrollbox" style="max-height:352px"><table class="dtable small-t">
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
      <p class="small muted">Gemiddeld bereik per post. Advertenties tellen niet mee. Vakjes met een stippelrand: minder dan 5 posts, nog niet betrouwbaar.</p>
    </div>
    <div class="card">
      <div class="card-head"><h2>Wat werkt per soort post</h2><span class="small muted">${esc(p.label)} · gem. bereik per post</span></div>
      ${typeRows}
      <div class="insights"><h3>Wat viel op</h3>
        ${bullets.length ? `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '<p class="small muted">Nog niet genoeg gegevens.</p>'}</div>
    </div>
  </section>`;
}
