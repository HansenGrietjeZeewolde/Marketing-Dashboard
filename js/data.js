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

// Maandcijfers van Meta (account_month_totals) aan de maandrijen van account_monthly hangen:
//   reach_month   uniek bereik over de hele maand
//   interactions_calculated   Facebook-interacties, berekend door meta-sync
// Ontbreekt een cijfer, dan blijft het null en toont het dashboard "–".
export function mergeMonthTotals(accountMonthly, monthTotals) {
  const key = (r) => `${r.location_id}|${r.platform}|${String(r.month).slice(0, 7)}`;
  const idx = new Map((monthTotals || []).map((r) => [key(r), r]));
  return accountMonthly.map((r) => {
    const t = idx.get(key(r));
    // Bereik 0 terwijl er wel weergaven zijn kan niet: dan heeft Meta het niet geleverd.
    const reach = t?.reach === null || t?.reach === undefined || (!Number(t.reach) && Number(r.views) > 0) ? null : Number(t.reach);
    return { ...r, reach_month: reach, interactions_calculated: t?.interactions_calculated ?? null };
  });
}

// Kerncijfers per kalendermaand, per locatie+platform:
//   weergaven    hele account (account_monthly) als Meta de hele maand leverde, anders opgeteld per post
//   bereik       alleen het unieke maandcijfer van Meta; anders onbekend (null). Nooit een optelsom van dagen.
//   interacties  Instagram: hele account, anders opgeteld per post. Facebook: het berekende cijfer of null.
// Bereik en interacties staan los van elkaar; `src` zegt per cijfer waar het vandaan komt.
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
const known = (v) => v !== null && v !== undefined;
export function monthKpis(posts, accountMonthly, { location = 'alle', month, platform = 'samen' }) {
  const locs = LOCATIONS.filter((l) => location === 'alle' || l.id === location);
  const plats = PLATFORMS.filter((p) => platform === 'samen' || p === platform);
  const parts = [];
  for (const l of locs) for (const pl of plats) {
    const ps = postsOf(posts, l.id, pl, month);
    const row = accountMonthly.find((r) => r.location_id === l.id && r.platform === pl && r.month.slice(0, 7) === month);
    // Dagcijfers alleen gebruiken als Meta de hele maand (tot nu toe) geleverd heeft.
    const acc = row && row.complete !== false ? row : null;
    const part = { location_id: l.id, platform: pl, posts: ps.length, src: {} };

    // Weergaven 0 betekent: niet geleverd.
    const accViews = Number(acc?.views) > 0;
    part.views = accViews ? Number(acc.views) : sum(ps, 'views');
    part.src.views = accViews ? 'account' : 'posts';

    part.reach = known(row?.reach_month) ? Number(row.reach_month) : null;
    part.src.reach = part.reach === null ? null : 'maand';

    if (pl === 'facebook') {
      part.interactions = known(row?.interactions_calculated) ? Number(row.interactions_calculated) : null;
      part.src.interactions = part.interactions === null ? null : 'berekend';
    } else {
      // 0 is een geldige waarde, tenzij de posts wél interacties hebben (Meta levert het
      // accountcijfer pas vanaf augustus 2025 en geeft daarvóór 0).
      const fromPosts = sum(ps, 'interactions');
      const useAcc = acc && known(acc.total_interactions) && (Number(acc.total_interactions) > 0 || fromPosts === 0);
      part.interactions = useAcc ? Number(acc.total_interactions) : fromPosts;
      part.src.interactions = useAcc ? 'account' : 'posts';
    }
    if (ps.length > 0 || accViews) parts.push(part);
  }
  return kpiSum(parts);
}

// Som die onbekend (null) is zodra een van de delen onbekend is: een deel van het totaal
// tonen alsof het alles is, zou een te laag cijfer geven.
const strictSum = (rows, k) => (!rows.length || rows.some((r) => !known(r[k])) ? null : sum(rows, k));

// Engagement rate: interacties ÷ bereik, alleen als beide van het hele account in dezelfde
// maand zijn. Dat kan alleen bij Instagram; de berekende Facebook-interacties zijn te laag
// om eerlijk te vergelijken. Bij Facebook en Instagram samen is dit dus het Instagram-cijfer.
function engagementRate(parts) {
  const ig = parts.filter((p) => p.platform === 'instagram');
  if (!ig.length || ig.some((p) => p.split || p.src.interactions !== 'account' || p.src.reach !== 'maand')) return null;
  const reach = sum(ig, 'reach');
  return reach ? sum(ig, 'interactions') / reach : null;
}

export function kpiSum(parts) {
  const reach = strictSum(parts, 'reach');
  return { parts, keys: parts.map((p) => `${p.location_id}|${p.platform}`), posts: sum(parts, 'posts'),
    views: sum(parts, 'views'), reach, interactions: strictSum(parts, 'interactions'), er: engagementRate(parts),
    basis: reach === null ? 'onbekend' : parts.length > 1 ? 'opgeteld' : 'uniek' };
}
// Vergelijk twee maanden alleen over de accounts die in beide maanden cijfers hebben.
export function comparableKpis(cur, prev) {
  const both = cur.keys.filter((k) => prev.keys.includes(k));
  const pick = (k) => k.parts.filter((p) => both.includes(`${p.location_id}|${p.platform}`));
  return { c: kpiSum(pick(cur)), p: kpiSum(pick(prev)), partial: both.length > 0 && both.length < cur.keys.length, any: both.length > 0 };
}
// Toelichting bij bereik, naar `basis` van de kerncijfers.
export const BASIS_LABEL = {
  uniek: 'Unieke mensen in deze kalendermaand',
  opgeteld: 'Uniek per maand, locatie en platform, daarna opgeteld: dezelfde persoon kan vaker meetellen',
  onbekend: 'Meta levert niet voor alle gekozen maanden en accounts uniek bereik'
};
export const interactionsNote = (platform) => ({
  facebook: 'Berekend: reacties, opmerkingen en gedeeld, ook op verhalen. Lager dan in Meta',
  instagram: 'Likes, reacties, gedeeld, opgeslagen'
}[platform] || 'Instagram volgens Meta, Facebook berekend (lager dan in Meta)');

// procentuele verandering; null als er niets te vergelijken valt
export function delta(cur, prev) {
  if (cur === null || prev === null || prev === undefined || prev === 0) return null;
  return (cur - prev) / prev;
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

// Uitspraken over locaties en het totale bereik gebruiken dezelfde kerncijfers als de tabel
// per locatie: `locations` = [{ name, k }], `total` = de totaalrij, `cmp` = comparableKpis.
// Uitspraken over losse posts gebruiken de postcijfers.
export function autoInsights({ posts, locations = [], total = null, cmp = null, cmpLabel = '' }) {
  const out = [];
  if (locations.length > 1 && total) {
    if (total.reach) {
      const s = [...locations].sort((a, b) => b.k.reach - a.k.reach)[0];
      if (s.k.reach / total.reach > 0.5) out.push(`${s.name} leverde ${pct(s.k.reach / total.reach)} van het opgetelde bereik.`);
    }
    const ers = locations.filter((x) => x.k.er !== null).sort((a, b) => b.k.er - a.k.er);
    const er = (x) => `${(x * 100).toFixed(2).replace('.', ',')}%`;
    if (ers.length > 1) out.push(`De hoogste engagement rate op Instagram had ${ers[0].name}: ${er(ers[0].k.er)}${total.er === null ? '' : `, tegen ${er(total.er)} voor alle locaties samen`}.`);
  }
  if (posts.length) {
    const best = [...posts].sort(byReach)[0];
    if (best.reach) out.push(`De beste post was een ${(TYPE_LABEL[best.media_type] || '').toLowerCase()} van ${dayLabel(best)} met ${n0(best.reach)} bereik.`);
    const types = byType(posts).filter((x) => x.count >= 2);
    if (types.length >= 2) {
      const [a, b] = types;
      out.push(`${TYPE_PLURAL[a.type] || a.label} haalden gemiddeld meer bereik dan ${(TYPE_PLURAL[b.type] || b.label).toLowerCase()}: ${n0(a.avgReach)} tegen ${n0(b.avgReach)} per post.`);
    }
  }
  if (cmp?.any && cmp.c.reach !== null) {
    const d = delta(cmp.c.reach, cmp.p.reach);
    if (d !== null && Math.abs(d) >= 0.05) out.push(`Het bereik was ${pct(d)} ${d > 0 ? 'hoger' : 'lager'} dan in ${cmpLabel}: ${n0(cmp.c.reach)} tegen ${n0(cmp.p.reach)}${cmp.partial ? ' (alleen accounts met cijfers in beide perioden)' : ''}.`);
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

// Kerncijfers over een reeks maanden: de som van de maanden (zie monthKpis). Bij "advertenties" tellen
// de betaalde weergaven en interacties uit de advertentiedagcijfers van die maand
// (`paid`, per locatie en platform); "organisch" is het totaal min dat betaalde deel,
// met minimaal 0. Voor Facebook-interacties kan dat niet: het berekende totaal en de betaalde
// interacties meten niet hetzelfde (november 2026, Kabouterbos: 134 betaald tegenover 83
// berekend), dus daar is organisch onbekend. Bereik (en volgers) kan Meta niet splitsen: dat blijft het totaal.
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
      const organic = part.platform === 'facebook' || part.interactions === null ? null : Math.max(0, part.interactions - pi);
      parts.push({ ...part, split: true, posts: ps.filter((p) => inSource(p, bron)).length,
        views: bron === 'advertenties' ? pv : Math.max(0, part.views - pv),
        interactions: bron === 'advertenties' ? pi : organic });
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

// Bereik per maand (zelfde basis als de kerncijfers van één maand); null = onbekend.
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
