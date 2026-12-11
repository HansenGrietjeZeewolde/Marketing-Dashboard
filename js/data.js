// =====================================================================
// Gegevens laden en uitrekenen. Alle berekeningen zijn losse functies
// zonder browser-afhankelijkheden, zodat ze ook in Node te testen zijn.
// =====================================================================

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
const has = (rows, k) => rows.some((r) => r[k] !== null && r[k] !== undefined);

export function totals(posts) {
  const reach = sum(posts, 'reach');
  const interactions = sum(posts, 'interactions');
  return {
    posts: posts.length,
    views: sum(posts, 'views'),
    reach,
    interactions,
    likes: sum(posts, 'likes'),
    comments: sum(posts, 'comments'),
    shares: sum(posts, 'shares'),
    saves: has(posts, 'saves') ? sum(posts, 'saves') : null,
    er: reach ? interactions / reach : null
  };
}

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

// Vergelijk alleen locatie+platform-combinaties die in beide maanden data
// hebben; anders lijkt een maand met ontbrekende exports een grote daling.
// Kerncijfers per kalendermaand. Per locatie+platform gebruiken we de cijfers
// van het hele account (account_monthly: alles wat in die maand bekeken is,
// ook oudere posts) als Meta die levert; anders de optelsom van de posts die in
// die maand geplaatst zijn. `basis` zegt welke van de twee het werd.
const PLATFORMS = ['facebook', 'instagram'];
// Snelle opzoeklijst: posts per locatie|platform|maand (eenmaal per lijst opgebouwd).
const INDEX = new WeakMap();
export function postsOf(posts, locationId, platform, month) {
  let idx = INDEX.get(posts);
  if (!idx) {
    idx = new Map();
    for (const p of posts) { const k = `${p.location_id}|${p.platform}|${monthOf(p)}`; (idx.get(k) || idx.set(k, []).get(k)).push(p); }
    INDEX.set(posts, idx);
  }
  return idx.get(`${locationId}|${platform}|${month}`) || [];
}
const ACCOUNT_FIELD = { views: 'views', reach: 'reach_daily_sum', interactions: 'total_interactions' };
export function monthKpis(posts, accountMonthly, { location = 'alle', month, platform = 'samen' }) {
  const locs = LOCATIONS.filter((l) => location === 'alle' || l.id === location);
  const plats = PLATFORMS.filter((p) => platform === 'samen' || p === platform);
  const parts = [];
  for (const l of locs) for (const pl of plats) {
    const ps = postsOf(posts, l.id, pl, month);
    // Alleen accountcijfers gebruiken als Meta de hele maand (tot nu toe) geleverd heeft.
    const acc = accountMonthly.find((r) => r.location_id === l.id && r.platform === pl && r.month.slice(0, 7) === month && r.complete !== false);
    const part = { location_id: l.id, platform: pl, posts: ps.length, src: {} };
    // Meta levert sommige accountcijfers pas vanaf een bepaalde datum en geeft daarvoor 0
    // (bijv. Facebook-bereik vóór april 2025). Een 0 of leeg cijfer telt als 'niet geleverd'.
    // Bereik en interacties horen bij elkaar (engagement rate): allebei van het account, of allebei van de posts.
    const ok = (f) => acc && acc[f] !== null && acc[f] !== undefined && Number(acc[f]) > 0;
    const use = { views: ok('views'), reach: ok('reach_daily_sum') && ok('total_interactions') };
    use.interactions = use.reach;
    for (const [m, f] of Object.entries(ACCOUNT_FIELD)) {
      if (use[m]) { part[m] = Number(acc[f]); part.src[m] = 'account'; }
      else { part[m] = sum(ps, m); part.src[m] = 'posts'; }
    }
    part.hasData = ps.length > 0 || Object.values(part.src).includes('account');
    parts.push(part);
  }
  return kpiSum(parts.filter((p) => p.hasData));
}
export function kpiSum(parts) {
  const views = sum(parts, 'views'), reach = sum(parts, 'reach'), interactions = sum(parts, 'interactions');
  const srcs = parts.flatMap((p) => Object.values(p.src));
  const basis = !srcs.length ? 'posts' : srcs.every((s) => s === 'account') ? 'account' : srcs.every((s) => s === 'posts') ? 'posts' : 'mixed';
  const byLocation = (metric) => {
    const total = sum(parts, metric);
    return LOCATIONS.map((l) => {
      const v = sum(parts.filter((p) => p.location_id === l.id), metric);
      return { ...l, value: v, share: total ? v / total : 0 };
    });
  };
  return { parts, keys: parts.map((p) => `${p.location_id}|${p.platform}`), posts: sum(parts, 'posts'),
    views, reach, interactions, er: reach ? interactions / reach : null, basis, byLocation };
}
// Vergelijk twee maanden alleen over de accounts die in beide maanden cijfers hebben.
export function comparableKpis(cur, prev) {
  const both = cur.keys.filter((k) => prev.keys.includes(k));
  const pick = (k) => k.parts.filter((p) => both.includes(`${p.location_id}|${p.platform}`));
  return { c: kpiSum(pick(cur)), p: kpiSum(pick(prev)), partial: both.length > 0 && both.length < cur.keys.length, any: both.length > 0 };
}
export const BASIS_LABEL = {
  account: 'Hele account in deze kalendermaand',
  posts: 'Opgeteld over de posts van deze maand',
  mixed: 'Deels hele account, deels opgeteld per post'
};

export function comparable(cur, prev) {
  const key = (p) => `${p.location_id}|${p.platform}`;
  const both = new Set(cur.map(key).filter((k) => prev.some((p) => key(p) === k)));
  return [cur.filter((p) => both.has(key(p))), prev.filter((p) => both.has(key(p)))];
}

// procentuele verandering; null als er niets te vergelijken valt
export function delta(cur, prev) {
  if (cur === null || prev === null || prev === undefined || prev === 0) return null;
  return (cur - prev) / prev;
}

// aandeel per locatie in een metric
export function shares(posts, metric) {
  const total = sum(posts, metric);
  return LOCATIONS.map((l) => {
    const v = sum(posts.filter((p) => p.location_id === l.id), metric);
    return { ...l, value: v, share: total ? v / total : 0 };
  });
}

// ---------- posts ----------
export const byReach = (a, b) => (b.reach || 0) - (a.reach || 0) || (b.interactions || 0) - (a.interactions || 0);
export function byType(posts) {
  const groups = {};
  for (const p of posts) (groups[p.media_type] ??= []).push(p);
  return Object.entries(groups).map(([type, rows]) => ({
    type, label: TYPE_LABEL[type] || type, plural: TYPE_PLURAL[type] || type, count: rows.length,
    avgReach: sum(rows, 'reach') / rows.length,
    avgInteractions: sum(rows, 'interactions') / rows.length
  })).sort((a, b) => b.avgReach - a.avgReach);
}

export const SLOTS = [
  { id: 'ochtend', label: 'Ochtend', hint: 'voor 12 u', test: (h) => h < 12 },
  { id: 'middag', label: 'Middag', hint: '12–17 u', test: (h) => h >= 12 && h < 17 },
  { id: 'avond', label: 'Avond', hint: 'na 17 u', test: (h) => h >= 17 }
];
// ---------- automatische samenvatting (zonder AI) ----------
const pct = (x) => `${Math.round(Math.abs(x) * 100)}%`;
const n0 = (x) => Math.round(x).toLocaleString('nl-NL');

export function autoInsights({ posts, prevPosts, location, screen }) {
  const out = [];
  if (!posts.length) return out;
  const t = totals(posts);
  const best = [...posts].sort(byReach)[0];

  if (location === 'alle') {
    const s = shares(posts, 'reach').sort((a, b) => b.share - a.share)[0];
    if (s.share > 0.5) out.push(`${s.name} leverde ${pct(s.share)} van al het bereik deze maand.`);
    const ers = LOCATIONS.map((l) => ({ l, t: totals(posts.filter((x) => x.location_id === l.id)) }))
      .filter((x) => x.t.posts && x.t.er !== null).sort((a, b) => b.t.er - a.t.er);
    if (ers.length > 1) out.push(`De hoogste engagement rate had ${ers[0].l.name}: ${(ers[0].t.er * 100).toFixed(2).replace('.', ',')}%, tegen ${(t.er * 100).toFixed(2).replace('.', ',')}% gemiddeld.`);
  }
  if (best && t.reach) {
    out.push(`De beste post was een ${(TYPE_LABEL[best.media_type] || '').toLowerCase()} van ${dayLabel(best)} met ${n0(best.reach)} bereik: ${pct(best.reach / t.reach)} van het bereik van de maand.`);
  }
  const types = byType(posts).filter((x) => x.count >= 2);
  if (types.length >= 2) {
    const [a, b] = types;
    out.push(`${TYPE_PLURAL[a.type] || a.label} haalden gemiddeld meer bereik dan ${(TYPE_PLURAL[b.type] || b.label).toLowerCase()}: ${n0(a.avgReach)} tegen ${n0(b.avgReach)} per post.`);
  }
  const [cc, pc] = comparable(posts, prevPosts);
  if (pc.length) {
    const tc = totals(cc), tp = totals(pc);
    const d = delta(tc.reach, tp.reach);
    const scope = cc.length === posts.length ? '' : ' (alleen accounts met cijfers in beide maanden)';
    if (d !== null && Math.abs(d) >= 0.05) out.push(`Het bereik was ${pct(d)} ${d > 0 ? 'hoger' : 'lager'} dan vorige maand: ${n0(tc.reach)} tegen ${n0(tp.reach)}${scope}.`);
  }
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
// Een post telt als advertentie zodra hij (ook) gepromoot is of alleen als advertentie bestaat.
export const inSource = (p, bron) => bron === 'alle' || (bron === 'organisch' ? !p.is_ad : Boolean(p.is_ad));

// Kerncijfers over een reeks maanden: de som van de maanden (per maand het hele
// account als Meta dat levert, anders opgeteld per post). Bij "advertenties" tellen
// de betaalde weergaven en interacties uit de advertentiedagcijfers van die maand
// (`paid`, per locatie en platform); "organisch" is het totaal min dat betaalde deel,
// met minimaal 0. Bereik (en volgers) kan Meta niet splitsen: dat blijft het totaal.
export function periodKpis(posts, accountMonthly, { location = 'alle', platform = 'samen', months, bron = 'alle', paid = null }) {
  const parts = [];
  const split = bron !== 'alle';
  const canSplit = Array.isArray(paid);
  const idx = canSplit ? paidIndex(paid) : null;
  for (const month of months) {
    for (const part of monthKpis(posts, accountMonthly, { location, month, platform }).parts) {
      if (!split) { parts.push(part); continue; }
      const ps = postsOf(posts, part.location_id, part.platform, month);
      const ad = idx?.get(`${part.location_id}|${part.platform}|${month}`);
      const pv = Number(ad?.views) || 0, pi = Number(ad?.interactions) || 0;
      parts.push({ ...part, posts: ps.filter((p) => inSource(p, bron)).length,
        views: bron === 'advertenties' ? pv : Math.max(0, part.views - pv),
        interactions: bron === 'advertenties' ? pi : Math.max(0, part.interactions - pi) });
    }
  }
  const k = kpiSum(parts);
  k.unsplit = split && !canSplit;   // advertentiecijfers niet geladen: weergaven en interacties onbekend
  return k;
}

// Posts in een reeks maanden, gefilterd op locatie, platform en bron.
export function postsIn(posts, { location = 'alle', platform = 'samen', months, bron = 'alle' }) {
  const set = new Set(months);
  return posts.filter((p) => set.has(monthOf(p)) && (location === 'alle' || p.location_id === location) &&
    (platform === 'samen' || p.platform === platform) && inSource(p, bron));
}

// Bereik per maand (zelfde basis als de kerncijfers van één maand).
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

// Eerste maand met een volgersstand per platform (binnen locatie), of null.
export function firstFollowerMonth(accountMonthly, { location = 'alle', platform }) {
  const ms = accountMonthly.filter((r) => (location === 'alle' || r.location_id === location) && r.platform === platform &&
    r.followers_end !== null && r.followers_end !== undefined).map((r) => r.month.slice(0, 7)).sort();
  return ms[0] || null;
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
