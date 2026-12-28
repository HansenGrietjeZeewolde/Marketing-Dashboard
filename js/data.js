// =====================================================================
// Gegevens laden en uitrekenen. Alle berekeningen zijn losse functies
// zonder browser-afhankelijkheden, zodat ze ook in Node te testen zijn.
// =====================================================================

import { BEGIN } from './begindata.js';

export const LOCATIONS = [
  { id: 'hg', name: 'Hans & Grietje', short: 'Hans & Grietje', abbr: 'H&G', color: '#E41C2D', sub: 'Pannenkoekenhuis en Speelpark' },
  { id: 'kbb', name: 'Het Grote Kabouterbos', short: 'Kabouterbos', abbr: 'KBB', color: '#D99A1F', sub: 'Dronten' },
  { id: 'hbvp', name: 'Heksenblotevoetenpad', short: 'Heksenblotevoetenpad', abbr: 'HBVP', color: '#3F7A46', sub: 'Zeewolde' },
  { id: 'bb', name: 'De Betovering', short: 'Betovering', abbr: 'BB', color: '#6B4596', sub: '' }
];
export const loc = (id) => LOCATIONS.find((l) => l.id === id);

const MON = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const DAYS = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

// published_local komt als "2026-07-04T18:02:00" (Nederlandse tijd)
export const monthOf = (p) => p.published_local.slice(0, 7);
export const hourOf = (p) => Number(p.published_local.slice(11, 13));
export function dayLabel(p) {
  const d = p.published_local.slice(0, 10);
  const wd = DAYS[new Date(d + 'T12:00:00Z').getUTCDay()];
  return `${wd} ${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
}
export const timeLabel = (p) => p.published_local.slice(11, 16);

export const TYPE_LABEL = { reel: 'Reel', photo: 'Foto', carousel: 'Carrousel', video: 'Video', story: 'Story', text: 'Tekst', link: 'Link', other: 'Overig' };
export const TYPE_PLURAL = { reel: 'Reels', photo: "Foto's", carousel: 'Carrousels', video: "Video's", story: 'Stories', text: 'Tekstposts', link: 'Linkposts', other: 'Overige posts' };
export const PLATFORM_LABEL = { facebook: 'Facebook', instagram: 'Instagram' };

// ---------- kerncijfers ----------
const sum = (rows, k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
const known = (v) => v !== null && v !== undefined;
const has = (rows, k) => rows.some((r) => r[k] !== null && r[k] !== undefined);

export function followers(accountMonthly, { location = 'alle', month, platform = 'samen' }) {
  const rows = accountMonthly.filter((r) =>
    (location === 'alle' || r.location_id === location) && r.month.slice(0, 7) === month &&
    (platform === 'samen' || r.platform === platform));
  const withTotal = rows.filter((r) => r.followers_end !== null && r.followers_end !== undefined);
  // Welke accounts horen bij deze selectie (ongeacht de maand)? Ontbreekt de stand van
  // een van die accounts in deze maand, dan is het totaal maar een deel.
  const key = (r) => `${r.location_id}|${r.platform}`;
  const expected = new Set(accountMonthly.filter((r) =>
    (location === 'alle' || r.location_id === location) && (platform === 'samen' || r.platform === platform)).map(key));
  const have = new Set(withTotal.map(key));
  const missing = [...expected].filter((k) => !have.has(k));
  // Maandsommen (nieuwe volgers, bereik bij volgers) alleen als elke rij een complete maand is.
  const full = rows.length > 0 && rows.every((r) => r.complete !== false);
  return {
    total: withTotal.length ? sum(withTotal, 'followers_end') : null,
    estimated: withTotal.some((r) => r.followers_estimated),
    missingPlatforms: [...new Set(missing.map((k) => k.split('|')[1]))],
    gained: full && has(rows, 'follows') ? sum(rows, 'follows') : null,
    lost: full && has(rows, 'unfollows') ? sum(rows, 'unfollows') : null,
    reachFollowers: full && has(rows, 'reach_followers') ? sum(rows, 'reach_followers') : null,
    reachNonFollowers: full && has(rows, 'reach_non_followers') ? sum(rows, 'reach_non_followers') : null,
    byLocation: Object.fromEntries(LOCATIONS.map((l) => {
      const r = withTotal.filter((x) => x.location_id === l.id);
      return [l.id, r.length ? sum(r, 'followers_end') : null];
    }))
  };
}

// Facebook-posts: de ruimere telling van likes, reacties en gedeeld (fb_post_activity). Bestaat
// die niet, dan blijft het cijfer van de post zelf staan. Nooit lager dan wat al bekend was.
export function mergeFbActivity(posts, activity) {
  if (!activity?.length) return posts;
  const by = new Map(activity.map((a) => [a.post_id, a]));
  return posts.map((p) => {
    const a = p.platform === 'facebook' ? by.get(p.id) : null;
    if (!a) return p;
    const top = (k) => Math.max(Number(p[k]) || 0, Number(a[k]) || 0);
    const likes = top('likes'), comments = top('comments'), shares = top('shares');
    return { ...p, likes, comments, shares, interactions: Math.max(Number(p.interactions) || 0, likes + comments + shares) };
  });
}

// Maandcijfers van Meta (account_month_totals) aan de maandrijen van account_monthly hangen:
// reach_month = uniek bereik over de hele maand. Bestaat de tabel nog niet of ontbreekt een
// maand, dan blijft het null en toont het dashboard "–".
// Instagram-interacties: Meta telt sinds december 2026 anders, ook voor oude maanden. Zodra die
// telling er is (kolom interactions), gebruiken we alleen die: oud en nieuw door elkaar is niet
// te vergelijken. Zonder die kolom blijft de oude telling uit account_monthly staan.
export const hasRecount = (monthTotals) => (monthTotals || []).some((r) => r.platform === 'instagram' && known(r.interactions));
export function mergeMonthTotals(accountMonthly, monthTotals) {
  const key = (r) => `${r.location_id}|${r.platform}|${String(r.month).slice(0, 7)}`;
  const idx = new Map((monthTotals || []).map((r) => [key(r), r]));
  const recount = hasRecount(monthTotals);
  return accountMonthly.map((r) => {
    const { reach, interactions, interactions_calc: calc, reach_until: until, interactions_calc_until: calcUntil } = idx.get(key(r)) || {};
    // int_until: t/m welke dag de interacties lopen. Bij Facebook pas bekend met de kolom interactions_calc_until.
    const out = { ...r, reach_month: known(reach) ? Number(reach) : null, interactions_calc: known(calc) ? Number(calc) : null,
      int_until: (r.platform === 'facebook' ? calcUntil : until) || null };
    if (recount && r.platform === 'instagram') out.total_interactions = known(interactions) ? Number(interactions) : null;
    return out;
  });
}

// ---------- de lopende maand ----------
const DAG = 86400000;
export const daysInMonth = (m) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate();

// Laatste dag die bij de laatste ophaalronde helemaal voorbij was. Een dag van Meta eindigt om
// 07:00 of 08:00 UTC op de dag erna; we rekenen met 08:00.
export const lastFullDay = (syncedAt) => (syncedAt ? new Date(Date.parse(syncedAt) - 8 * 3600000 - DAG).toISOString().slice(0, 10) : '');

// Weergaven per dag (account_daily): "locatie|platform|maand" → [dag 1, dag 2, …].
export function dayIndex(daily) {
  const idx = new Map();
  for (const r of daily || []) {
    if (!known(r.views)) continue;
    const k = `${r.location_id}|${r.platform}|${r.day.slice(0, 7)}`;
    (idx.get(k) || idx.set(k, []).get(k))[Number(r.day.slice(8, 10)) - 1] = Number(r.views);
  }
  return idx;
}
// Som van dag 1 t/m n (hooguit de hele maand); null als er een dag ontbreekt.
function firstDays(days, key, month, n) {
  const list = days.get(`${key}|${month}`) || [];
  let total = 0;
  for (let i = 0; i < Math.min(n, daysInMonth(month)); i++) {
    if (!known(list[i])) return null;
    total += list[i];
  }
  return total;
}

// Lopende maand: weergaven alleen over volledige dagen, voor alle accounts dezelfde dagen. Een
// account dat meer dan 3 dagen achterloopt, houdt de rest niet tegen maar is zelf onbekend.
// `full_days` = aantal volledige dagen; `int_days` = hetzelfde voor de interacties.
const MAX_LAG = 3;
export function applyRunningMonth(accountMonthly, days, accounts, month) {
  const cap = new Map((accounts || []).map((a) => {
    const d = lastFullDay(a.last_synced_at);
    return [`${a.location_id}|${a.platform}`, d.slice(0, 7) === month ? Number(d.slice(8, 10)) : d > month ? daysInMonth(month) : 0];
  }));
  const count = (r) => {
    const key = `${r.location_id}|${r.platform}`, list = days.get(`${key}|${month}`) || [];
    let n = 0;
    while (n < (cap.get(key) ?? 0) && known(list[n])) n++;
    return n;
  };
  const running = accountMonthly.filter((r) => r.month.slice(0, 7) === month);
  const n = new Map(running.map((r) => [r, count(r)]));
  const top = Math.max(0, ...n.values());
  const ok = [...n.values()].filter((v) => v > 0 && v >= top - MAX_LAG);
  const common = ok.length ? Math.min(...ok) : 0;
  return accountMonthly.map((r) => {
    if (!n.has(r)) return r;
    const use = n.get(r) >= common ? common : 0;
    const until = String(r.int_until || '');
    return { ...r, complete: use > 0, full_days: use, int_days: until.slice(0, 7) === month ? Number(until.slice(8, 10)) : null,
      views: use ? firstDays(days, `${r.location_id}|${r.platform}`, month, use) : null };
  });
}

// Verwachting voor de hele maand: stand ÷ volledige dagen × dagen in de maand, per account en dan
// opgeteld. Pas vanaf 7 volledige dagen. Nooit voor bereik: dezelfde mensen komen terug.
export const FORECAST_MIN_DAYS = 7;
export function forecast(k, metric, month) {
  if (!['views', 'interactions'].includes(metric) || k[metric] === null) return null;
  const n = k.parts.map((p) => (metric === 'views' ? p.full_days : p.int_days));
  if (!n.length || n.some((x) => !known(x))) return { reason: 'onbekend' };
  const days = Math.min(...n);
  if (days < FORECAST_MIN_DAYS) return { reason: 'kort', days };
  return { days, now: k[metric], expected: Math.round(k.parts.reduce((a, p, i) => a + (p[metric] / n[i]) * daysInMonth(month), 0)) };
}

// Een advertentie die niet als gewone post op de pagina staat. Telt nooit mee als post.
export const isAdPost = (p) => (p.source ? p.source === 'ads' : Boolean(p.is_ad));

const PLATFORMS = ['facebook', 'instagram'];
export const METRICS = ['views', 'reach', 'interactions', 'er'];
// Snelle opzoeklijst: posts (zonder advertenties) per locatie|platform|maand.
const INDEX = new WeakMap();
function postsOf(posts, locationId, platform, month) {
  let idx = INDEX.get(posts);
  if (!idx) {
    idx = new Map();
    for (const p of posts) {
      if (isAdPost(p)) continue;
      const k = `${p.location_id}|${p.platform}|${monthOf(p)}`;
      (idx.get(k) || idx.set(k, []).get(k)).push(p);
    }
    INDEX.set(posts, idx);
  }
  return idx.get(`${locationId}|${platform}|${month}`) || [];
}

// Kerncijfers per kalendermaand, per locatie en platform. Altijd van het hele account, zoals
// Meta het levert; ontbreekt een cijfer (of een deel van de maand), dan is het null en toont
// het dashboard "–". Nooit een optelsom van posts of van dagbereik als vervanging.
//   weergaven    account_monthly, alleen als alle dagen er zijn
//   bereik       het unieke maandcijfer; 0 is geldig
//   interacties  Instagram: zie mergeMonthTotals, 0 is geldig. Facebook: zelf berekend
//                (interactions_calc), een benadering die lager is dan bij Meta. Daarom `approx`:
//                wel tonen, niet vergelijken. Het dagcijfer (page_post_engagements) telt klikken mee.
export function monthKpis(posts, accountMonthly, { location = 'alle', month, platform = 'samen' }) {
  const locs = LOCATIONS.filter((l) => location === 'alle' || l.id === location);
  const plats = PLATFORMS.filter((p) => platform === 'samen' || p === platform);
  const parts = [];
  for (const l of locs) for (const pl of plats) {
    const n = postsOf(posts, l.id, pl, month).length;
    const row = accountMonthly.find((r) => r.location_id === l.id && r.platform === pl && r.month.slice(0, 7) === month);
    const get = (metric, v, whole) => (whole && known(v) && BEGIN[pl][metric] && month >= BEGIN[pl][metric] ? Number(v) : null);
    const whole = Boolean(row) && row.complete !== false;
    const part = { location_id: l.id, platform: pl, month, posts: n,
      views: get('views', row?.views, whole),
      reach: get('reach', row?.reach_month, true),
      interactions: pl === 'facebook' ? get('interactions', row?.interactions_calc, true) : get('interactions', row?.total_interactions, whole) };
    if (row && 'full_days' in row) Object.assign(part, { running: true, full_days: row.full_days, int_days: row.int_days });
    part.approx = pl === 'facebook' && part.interactions !== null;
    // Geen posts en geen enkel cijfer: dit account was er toen nog niet, dus het telt niet mee.
    if (n > 0 || part.views !== null || part.reach !== null || Number(row?.views) > 0) parts.push(part);
  }
  return kpiSum(parts);
}

// Som die onbekend (null) is zodra een van de delen onbekend is: een deel van het totaal
// tonen alsof het alles is, geeft een te laag cijfer.
const strictSum = (rows, k) => (!rows.length || rows.some((r) => !known(r[k])) ? null : sum(rows, k));

// Engagement rate = interacties ÷ uniek bereik van hetzelfde account in dezelfde maand.
// Alleen voor Instagram: van Facebook zijn de interacties niet volledig bekend.
const erOk = (p) => p.platform === 'instagram' && !p.split && known(p.reach) && known(p.interactions);
const rate = (parts) => (parts.length && parts.every(erOk) && sum(parts, 'reach') ? sum(parts, 'interactions') / sum(parts, 'reach') : null);
const partKey = (p) => `${p.location_id}|${p.platform}`;

export function kpiSum(parts) {
  const reach = strictSum(parts, 'reach');
  return { parts, keys: [...new Set(parts.map(partKey))], posts: sum(parts, 'posts'),
    views: strictSum(parts, 'views'), reach, interactions: strictSum(parts, 'interactions'), er: rate(parts),
    approx: parts.some((p) => p.approx),
    basis: reach === null ? 'onbekend' : parts.length > 1 ? 'opgeteld' : 'uniek' };
}

// "sep – nov", "mrt", of "jan, mrt – mei" bij een gat.
function monthSpans(months) {
  const name = (m) => MON[Number(m.slice(5)) - 1];
  const no = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5));
  const runs = [];
  for (const m of [...months].sort()) {
    const last = runs.at(-1);
    if (last && no(m) === no(last[1]) + 1) last[1] = m; else runs.push([m, m]);
  }
  return runs.map(([a, b]) => (a === b ? name(a) : `${name(a)} – ${name(b)}`)).join(', ');
}
const joinNl = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} en ${list.at(-1)}` : list[0] || '');

// Vergelijk twee perioden. c / p: waarde nu en toen over precies dezelfde accounts en maanden
// (null = niet te vergelijken). scope: waarover de vergelijking gaat als dat niet alles is
// ("alleen Instagram"), anders ''. De twee getallen en het verschil horen dus altijd bij elkaar.
//   periode ervoor  alleen accounts waarvan het cijfer in beide perioden voor elke maand bekend is
//   jaar (year)     per kanaal alleen de maanden die in beide jaren voor elk account bekend zijn
// Bereik, interacties en engagement rate van de lopende maand zijn nooit te vergelijken; weergaven
// wel, want `prev` telt dan over dezelfde dagen (zie periodKpis, sameDays). Berekende
// Facebook-interacties wijken per maand anders af van Meta: die doen niet mee.
export function comparableKpis(cur, prev, { year = false } = {}) {
  const out = { c: {}, p: {}, scope: {}, any: false };
  const running = cur.parts.some((p) => p.running);
  for (const m of METRICS) {
    const ok = (p) => (m === 'er' ? erOk(p) : known(p[m])) && !(m === 'interactions' && p.approx) && !(p.running && m !== 'views');
    const val = (ps) => (m === 'er' ? rate(ps) : strictSum(ps, m));
    let a = [], b = [], scope = '';
    if (year) {
      const back = (p) => `${Number(p.month.slice(0, 4)) - 1}${p.month.slice(4)}`;
      const plats = PLATFORMS.filter((pl) => [...cur.parts, ...prev.parts].some((p) => p.platform === pl));
      const months = [...new Set(cur.parts.map((p) => p.month))];
      const good = Object.fromEntries(plats.map((pl) => [pl, months.filter((month) => {
        const x = cur.parts.filter((p) => p.platform === pl && p.month === month);
        const y = prev.parts.filter((p) => p.platform === pl && x.length && p.month === back(x[0]));
        return x.length > 0 && x.length === y.length && x.every(ok) && y.every(ok) && x.every((p) => y.some((q) => partKey(q) === partKey(p)));
      })]));
      a = cur.parts.filter((p) => good[p.platform].includes(p.month));
      b = prev.parts.filter((p) => good[p.platform].some((month) => p.month === back({ month })));
      const used = plats.filter((pl) => good[pl].length);
      const all = (pl) => good[pl].length === months.length;
      if (used.length && !(used.length === plats.length && used.every(all))) {
        const same = new Set(used.map((pl) => good[pl].join())).size === 1;
        const names = used.map((pl) => PLATFORM_LABEL[pl]);
        scope = 'alleen ' + (!same ? joinNl(used.map((pl) => `${PLATFORM_LABEL[pl]} ${monthSpans(good[pl])}`))
          : [used.length < plats.length ? joinNl(names) : '', all(used[0]) ? '' : monthSpans(good[used[0]])].filter(Boolean).join(' '));
      }
    } else if (!(running && m !== 'views') && !(m === 'interactions' && (cur.approx || prev.approx))) {
      const good = (k) => new Set(k.keys.filter((key) => k.parts.filter((p) => partKey(p) === key).every(ok)));
      const x = good(cur), y = good(prev);
      const both = [...x].filter((k) => y.has(k));
      a = cur.parts.filter((p) => both.includes(partKey(p)));
      b = prev.parts.filter((p) => both.includes(partKey(p)));
      if (both.length && both.length < new Set([...cur.keys, ...prev.keys]).size) scope = 'alleen accounts die in beide perioden bekend zijn';
    }
    // Is het cijfer zelf onbekend ("–"), dan ook geen verschil tonen.
    const show = a.length > 0 && b.length > 0 && cur[m] !== null;
    out.c[m] = show ? val(a) : null;
    out.p[m] = show ? val(b) : null;
    out.scope[m] = show ? scope : '';
    if (show) out.any = true;
  }
  return out;
}

// Toelichting bij bereik, naar `basis` van de kerncijfers.
export const BASIS_LABEL = {
  uniek: 'Unieke mensen in deze kalendermaand',
  opgeteld: 'Uniek per maand en account, daarna opgeteld: dezelfde persoon kan vaker meetellen',
  onbekend: 'Uniek bereik is niet voor elke maand en elk account bekend'
};
export const RECOUNT_NOTE = 'Meta telt sinds december 2026 anders; lager dan in Business Suite.';
// compared: er staat een vergelijking bij (jaarvergelijking, alleen Instagram).
export const APPROX_NOTE = 'Zelf berekend, lager dan in Business Suite. Niet te vergelijken met andere perioden.';
export const interactionsNote = (platform, recount, compared = false) => ({
  instagram: recount ? RECOUNT_NOTE : 'Likes, reacties, gedeeld, opgeslagen',
  facebook: APPROX_NOTE
}[platform] || `Facebook is zelf berekend; het totaal is lager dan in Business Suite. ${compared ? 'Facebook doet niet mee in de vergelijking.' : 'Niet te vergelijken.'}`);

// procentuele verandering; null als er niets te vergelijken valt
export function delta(cur, prev) {
  if (cur === null || prev === null || prev === undefined || prev === 0) return null;
  return (cur - prev) / prev;
}

// ---------- posts ----------
// Varianten van dezelfde advertentie (zelfde locatie, platform en tekst) als één regel.
// Weergaven en interacties tel je op; bereik niet, want dezelfde persoon kan meer varianten
// zien. Bereik is er dus alleen als maar één variant cijfers heeft.
export function groupAds(posts) {
  const groups = new Map();
  for (const p of posts) {
    const text = String(p.caption || '').replace(/\s+/g, ' ').trim();
    const k = `${p.location_id}|${p.platform}|${text || p.id}`;
    (groups.get(k) || groups.set(k, []).get(k)).push(p);
  }
  return [...groups.values()].map((rows) => {
    const live = rows.filter((r) => known(r.views));
    const first = [...rows].sort((a, b) => a.published_local.localeCompare(b.published_local))[0];
    const best = [...live].sort((a, b) => b.views - a.views)[0] || first;
    const add = (k) => (has(live, k) ? sum(live, k) : null);
    return { ...best, published_local: first.published_local, variants: rows.length, is_ad: true,
      views: add('views'), reach: live.length === 1 ? live[0].reach : null, likes: add('likes'), comments: add('comments'),
      shares: add('shares'), saves: add('saves'), interactions: add('interactions') };
  });
}

// Kop boven een lijst met de beste (of slechtste) posts: noemt het cijfer waarop gerangschikt is.
const RANG_KOP = { reach: ['het meeste bereik', 'het minste bereik'], interactions: ['de meeste interacties', 'de minste interacties'] };
export function rankTitle(rang, n, worst = false) {
  const nr = n > 1 ? `${n} ` : '', noun = n === 1 ? 'post' : 'posts';
  const t = rang === 'views' ? `${nr}${worst ? 'minst' : 'meest'} bekeken ${noun}` : `${nr}${noun} met ${RANG_KOP[rang][worst ? 1 : 0]}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export const byReach = (a, b) => (b.reach || 0) - (a.reach || 0) || (b.interactions || 0) - (a.interactions || 0);
export function byType(posts) {
  const groups = {};
  for (const p of posts) (groups[p.media_type] ??= []).push(p);
  return Object.entries(groups).map(([type, rows]) => ({
    type, label: TYPE_LABEL[type] || type, plural: TYPE_PLURAL[type] || type, count: rows.length,
    avgReach: sum(rows, 'reach') / rows.length
  })).sort((a, b) => b.avgReach - a.avgReach);
}

export const SLOTS = [
  { id: 'ochtend', label: 'Ochtend', hint: 'voor 12 u', test: (h) => h < 12 },
  { id: 'middag', label: 'Middag', hint: '12–17 u', test: (h) => h >= 12 && h < 17 },
  { id: 'avond', label: 'Avond', hint: 'na 17 u', test: (h) => h >= 17 }
];
// ---------- automatische samenvatting (zonder AI) ----------
const pct = (x) => `${Math.round(Math.abs(x) * 100)}%`;
const er2 = (x) => `${(x * 100).toFixed(2).replace('.', ',')}%`;
const n0 = (x) => Math.round(x).toLocaleString('nl-NL');

// Uitspraken over locaties en het totale bereik gebruiken dezelfde kerncijfers als de tabel
// per locatie: `locations` = [{ name, k }], `total` = de totaalrij, `cmp` = comparableKpis.
// Uitspraken over losse posts gebruiken de postcijfers (zonder advertenties).
export function autoInsights({ posts, locations = [], total = null, cmp = null, cmpLabel = '' }) {
  const out = [];
  if (locations.length > 1 && total) {
    if (total.reach) {
      const s = [...locations].sort((a, b) => b.k.reach - a.k.reach)[0];
      if (s.k.reach / total.reach > 0.5) out.push(`${s.name} leverde ${pct(s.k.reach / total.reach)} van het opgetelde bereik.`);
    }
    const ers = locations.filter((x) => x.k.er !== null).sort((a, b) => b.k.er - a.k.er);
    if (ers.length > 1) out.push(`De hoogste engagement rate had ${ers[0].name}: ${er2(ers[0].k.er)}${total.er === null ? '' : `, tegen ${er2(total.er)} voor alle locaties samen`}.`);
  }
  if (posts.length) {
    const best = [...posts].sort(byReach)[0];
    if (best.reach) out.push(`De beste post was een ${(TYPE_LABEL[best.media_type] || '').toLowerCase()} van ${dayLabel(best)} met ${n0(best.reach)} bereik.`);
    const [a, b] = byType(posts).filter((x) => x.count >= 2);
    if (b) out.push(`${a.plural} haalden gemiddeld meer bereik dan ${b.plural.toLowerCase()}: ${n0(a.avgReach)} tegen ${n0(b.avgReach)} per post.`);
  }
  const d = cmp ? delta(cmp.c.reach, cmp.p.reach) : null;
  if (d !== null && Math.abs(d) >= 0.05) out.push(`Het bereik was ${pct(d)} ${d > 0 ? 'hoger' : 'lager'} dan in ${cmpLabel}: ${n0(cmp.c.reach)} tegen ${n0(cmp.p.reach)}${cmp.scope.reach ? ` (${cmp.scope.reach})` : ''}.`);
  return out.slice(0, 4);
}


// =====================================================================
// Perioden (meerdere maanden), organisch/betaald, verloop en beste momenten.
// =====================================================================

// Betaalde weergaven en interacties per locatie|platform|maand (ad_paid_monthly: de
// dagcijfers van de advertenties, in de maand waarin ze vertoond zijn).
const PAID = new WeakMap();
function paidIndex(paid) {
  let idx = PAID.get(paid);
  if (!idx) {
    idx = new Map(paid.map((r) => [`${r.location_id}|${r.platform}|${String(r.month).slice(0, 7)}`, r]));
    PAID.set(paid, idx);
  }
  return idx;
}
// ---------- Instagram-samenwerkingen ----------
// Posts van een ander account waar wij medeauteur van zijn (collab_posts). Een samenwerking
// tussen twee eigen accounts staat al bij de posts; die krijgt alleen een label (ownCollabLinks).
export const ownCollabLinks = (collabs) => new Set((collabs || []).filter((c) => c.own && c.permalink).map((c) => c.permalink));
export function collabPosts(collabs, { locations, months }) {
  const out = new Map();
  for (const c of collabs || []) {
    if (c.own || !locations.includes(c.location_id) || !months.includes(monthOf(c))) continue;
    const seen = out.get(c.external_id);
    if (seen) { seen.locations.push(c.location_id); continue; }   // één post bij twee locaties telt één keer
    const parts = [c.likes, c.comments, c.shares, c.saves];
    out.set(c.external_id, { ...c, id: `collab-${c.external_id}`, platform: 'instagram', locations: [c.location_id], is_collab: true, reach: null,
      interactions: parts.some((v) => !known(v)) ? null : parts.reduce((a, v) => a + v, 0) });   // een onbekend deel telt niet als 0
  }
  return [...out.values()];
}
// Gemiddelden naast elkaar. Weergaven alleen tussen reels: bij andere posts van een ander
// account geeft Meta ze niet. Bereik geeft Meta voor posts van een ander account nooit.
export function compareCollabs(collabs, own) {
  const avg = (list, key) => {
    const known = list.filter((p) => p[key] !== null && p[key] !== undefined);
    return { n: known.length, value: known.length ? Math.round(known.reduce((a, p) => a + Number(p[key]), 0) / known.length) : null };
  };
  const reels = (list) => list.filter((p) => p.media_type === 'reel');
  return {
    interactions: { collab: avg(collabs, 'interactions'), own: avg(own, 'interactions') },
    views: { collab: avg(reels(collabs), 'views'), own: avg(reels(own), 'views') },
    reach: { collab: { n: 0, value: null }, own: avg(own, 'reach') }
  };
}

// Een post telt als advertentie zodra hij (ook) gepromoot is of alleen als advertentie bestaat.
export const inSource = (p, bron) => bron === 'alle' || (bron === 'organisch' ? !isAdPost(p) : isAdPost(p) || Boolean(p.is_ad));

// Kerncijfers over een reeks maanden: de som van de maanden (zie monthKpis). Bij "advertenties"
// tellen de betaalde weergaven en interacties uit de advertentiedagcijfers van die maand
// (`paid`, per locatie en platform); "organisch" is het totaal min dat betaalde deel, met
// minimaal 0, en onbekend als het totaal onbekend is. Bereik (en volgers) kan Meta niet
// splitsen: dat blijft het totaal.
//
// sameDays: { month, days, index } — tel van die maand alleen dag 1 t/m `days` (om met de lopende
// maand te vergelijken). Alleen weergaven zijn er per dag; de rest is dan onbekend.
export function periodKpis(posts, accountMonthly, { location = 'alle', platform = 'samen', months, bron = 'alle', paid = null, sameDays = null }) {
  const parts = [];
  const split = bron !== 'alle';
  const canSplit = Array.isArray(paid);
  const idx = canSplit ? paidIndex(paid) : null;
  for (const month of months) {
    for (const part of monthKpis(posts, accountMonthly, { location, month, platform }).parts) {
      if (sameDays && month === sameDays.month) Object.assign(part, { reach: null, interactions: null, approx: false,
        views: part.views === null ? null : firstDays(sameDays.index, partKey(part), month, sameDays.days) });
      if (!split) { parts.push(part); continue; }
      const ad = idx?.get(`${part.location_id}|${part.platform}|${month}`);
      const paidOf = (m) => Number(ad?.[m]) || 0;
      const calc = (m) => (bron === 'advertenties' ? paidOf(m) : part[m] === null ? null : Math.max(0, part[m] - paidOf(m)));
      // Een benadering min een exact cijfer zegt niets: organisch blijft dan onbekend.
      const interactions = bron === 'organisch' && part.platform === 'facebook' ? null : calc('interactions');
      parts.push({ ...part, split: true, approx: false, posts: bron === 'advertenties' ? 0 : part.posts, views: calc('views'), interactions });
    }
  }
  const k = kpiSum(parts);
  k.unsplit = split && !canSplit;   // advertentiecijfers niet geladen: weergaven en interacties onbekend
  return k;
}

// Posts en advertenties in een reeks maanden, gefilterd op locatie, platform en bron.
export function postsIn(posts, { location = 'alle', platform = 'samen', months, bron = 'alle' }) {
  const set = new Set(months);
  return posts.filter((p) => set.has(monthOf(p)) && (location === 'alle' || p.location_id === location) &&
    (platform === 'samen' || p.platform === platform) && inSource(p, bron));
}

// Bereik per maand (zelfde cijfer als de kerncijfers van één maand); null = onbekend.
export const monthlyReach = (posts, accountMonthly, { location, platform, months }) =>
  months.map((month) => monthKpis(posts, accountMonthly, { location, month, platform }).reach);

// Volgers in twee maanden vergelijken: alleen accounts (locatie + platform) die in
// beide maanden een stand hebben. Anders lijkt een account dat later bekend werd
// (bijv. Instagram vanaf november 2026) een grote groei.
export function comparableFollowers(accountMonthly, { location = 'alle', platform = 'samen', month, cmpMonth }) {
  const stand = (m) => new Map(accountMonthly.filter((r) => (location === 'alle' || r.location_id === location) &&
    (platform === 'samen' || r.platform === platform) && r.month.slice(0, 7) === m &&
    r.followers_end !== null && r.followers_end !== undefined).map((r) => [`${r.location_id}|${r.platform}`, Number(r.followers_end)]));
  const a = stand(month), b = stand(cmpMonth);
  const both = [...a.keys()].filter((k) => b.has(k));
  const all = new Set([...a.keys(), ...b.keys()]);
  const tot = (m) => both.reduce((x, k) => x + m.get(k), 0);
  return { any: both.length > 0, partial: both.length > 0 && both.length < all.size,
    c: both.length ? tot(a) : null, p: both.length ? tot(b) : null,
    platforms: PLATFORMS.filter((pl) => both.some((k) => k.endsWith(`|${pl}`))) };
}

// Volgers aan het eind van elke maand (null als er geen stand is).
export const followerSeries = (accountMonthly, { location, platform, months }) =>
  months.map((month) => followers(accountMonthly, { location, month, platform }).total);

// Beste momenten: gemiddeld bereik per post per weekdag (ma–zo) × dagdeel.
export const WEEKDAYS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
export function bestMoments(posts) {
  const cells = WEEKDAYS.map(() => SLOTS.map(() => ({ n: 0, reach: 0 })));
  for (const p of posts) {
    if (p.reach === null || p.reach === undefined) continue;
    const wd = (new Date(p.published_local.slice(0, 10) + 'T12:00:00Z').getUTCDay() + 6) % 7;
    const s = SLOTS.findIndex((x) => x.test(hourOf(p)));
    cells[wd][s].n++; cells[wd][s].reach += Number(p.reach) || 0;
  }
  return cells.map((row) => row.map((c) => ({ n: c.n, avg: c.n ? c.reach / c.n : null })));
}

// Advertentieaccounts waarvan de pixel bij aankopen een bruikbaar bedrag meestuurt.
// Pas dan tonen we opbrengst: een bedrag boven nul op minstens 90% van de dagen met
// aankopen, en gemiddeld minstens € 1 per aankoop. Anders hoort het bedrag niet bij
// het aantal aankopen (bijv. € 199 bij 1.693 aankopen) en laten we het weg.
export const REVENUE_MIN_DAYS = 0.9;
export const REVENUE_MIN_PER_PURCHASE = 1;
export function revenueAccounts(adDaily) {
  const acc = new Map();
  for (const r of adDaily || []) {
    const n = Number(r.purchases) || 0;
    if (!n) continue;
    const v = Number(r.conversion_value) || 0;
    const a = acc.get(r.account_id) || acc.set(r.account_id, { days: 0, valued: 0, purchases: 0, value: 0 }).get(r.account_id);
    a.days++; a.purchases += n; a.value += v;
    if (v > 0) a.valued++;
  }
  return new Set([...acc].filter(([, a]) => a.value > 0 && a.valued >= a.days * REVENUE_MIN_DAYS &&
    a.value / a.purchases >= REVENUE_MIN_PER_PURCHASE).map(([id]) => id));
}
