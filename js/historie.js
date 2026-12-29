// =====================================================================
// Rekenwerk van de startpagina: alle cijfers per maand en per jaar, vanaf de eerste post.
// Los van de browser, zodat het in Node te testen is. Regels:
//  - onbekend is null, nooit 0;
//  - ontbreekt een maandcijfer bij Meta, dan telt het cijfer dat marketing met de hand bijhield
//    (manual, tabel account_month_manual). Het echte cijfer gaat altijd voor;
//  - weergaven = de hele pagina (account_monthly), zoals Business Suite; weergaven per post
//    (pviews) = alleen de posts zelf, vanaf 2025;
//  - bereik = uniek per maand. Per jaar het gemiddelde per maand, want dezelfde mensen komen terug;
//  - cijfers over posts alleen als minstens 90% van die posts een bruikbaar getal heeft (dekking);
//  - volgers = de stand aan het eind van de periode;
//  - de lopende maand vergelijken we met dezelfde dagen van een eerdere maand.
// Maanden zijn overal 0 (januari) t/m 11 (december).
// =====================================================================
import { BEGIN, POSTWEERGAVEN, dekking } from './begindata.js';
import { isAdPost, daysInMonth } from './data.js';

export const LIJNEN = [
  { id: 'followers', label: 'Volgers', kleur: '#1baf7a', licht: '#A3DFC9' },
  { id: 'views', label: 'Weergaven', kleur: '#2a78d6', licht: '#A9C9EF' },
  { id: 'reach', label: 'Bereik', kleur: '#8F4A10', licht: '#D3B79C' },
  { id: 'likes', label: 'Likes', kleur: '#e34948', licht: '#F4B6B6' },
  { id: 'comments', label: 'Opmerkingen', kleur: '#eda100', licht: '#F8D99A' },
  { id: 'posts', label: 'Posts', kleur: '#4a3aa7', licht: '#B7B0DC' }
];
const MND12 = Array.from({ length: 12 }, (_, m) => m);
const known = (v) => v !== null && v !== undefined;
export const ym = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const sumStrict = (list) => (!list.length || list.some((v) => !known(v)) ? null : list.reduce((a, b) => a + b, 0));

// Instagram-volgers van vóór de eerste echte stand: terugrekenen vanaf díé stand met de nieuwe en
// vertrokken volgers per maand. De database rekent terug vanaf vandaag; dan verschuift het verleden
// elke dag een beetje. Een maand zonder volledige gegevens blijft onbekend.
export function vasteVolgers(accountMonthly) {
  const per = new Map();
  for (const r of accountMonthly) if (r.platform === 'instagram') (per.get(r.account_id) || per.set(r.account_id, []).get(r.account_id)).push(r);
  const nieuw = new Map();
  for (const rows of per.values()) {
    rows.sort((a, b) => b.month.localeCompare(a.month));   // nieuwste eerst
    let i = rows.length - 1;
    while (i >= 0 && !(known(rows[i].followers_end) && !rows[i].followers_estimated)) i--;
    if (i < 0) continue;
    let stand = Number(rows[i].followers_end);
    for (let j = i + 1; j < rows.length; j++) {
      // Niet kijken naar followers_end van de database: die laat oude maanden weg zodra de nieuwste stand
      // een paar dagen voorloopt op de nieuwe en vertrokken volgers. Dat verschilt per moment van de dag.
      const later = rows[j - 1];
      if (stand !== null) stand = known(later.follows) ? stand - (Number(later.follows) - (Number(later.unfollows) || 0)) : null;
      nieuw.set(rows[j], rows[j].month.slice(0, 7) >= BEGIN.instagram.followers ? stand : null);
    }
  }
  return accountMonthly.map((r) => (nieuw.has(r) ? { ...r, followers_end: nieuw.get(r) } : r));
}

// data: { posts, accountMonthly, monthTotals, manual, days, accounts, allowed }; now: "2026-12".
export function maakHistorie(data, now) {
  const nowY = Number(now.slice(0, 4)), nowM = Number(now.slice(5)) - 1;
  const cel = new Map(), begin = {}, rows = data.posts.filter((p) => !isAdPost(p));
  for (const p of rows) {
    const acc = `${p.location_id}|${p.platform}`, month = p.published_local.slice(0, 7), k = `${acc}|${month}`;
    if (!begin[acc] || month < begin[acc]) begin[acc] = month;
    const c = cel.get(k) || cel.set(k, []).get(k);
    c.push(p);
  }
  const am = new Map(data.accountMonthly.map((r) => [`${r.location_id}|${r.platform}|${r.month.slice(0, 7)}`, r]));
  const mt = new Map((data.monthTotals || []).map((r) => [`${r.location_id}|${r.platform}|${String(r.month).slice(0, 7)}`, r]));
  const mh = new Map((data.manual || []).map((r) => [`${r.location_id}|${r.platform}|${String(r.month).slice(0, 7)}`, r]));
  // Tot welke dag van de lopende maand zijn er posts en volledige dagen met weergaven?
  const synced = (data.accounts || []).map((a) => a.last_synced_at).filter(Boolean).sort().pop();
  const syncDag = synced ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(synced)) : '';
  const postDag = syncDag.slice(0, 7) === now ? Number(syncDag.slice(8)) : syncDag > now ? daysInMonth(now) : 0;

  const tel = (list, id) => {
    if (id === 'posts') return list.length;
    return list.reduce((a, p) => a + (Number(p[id === 'pviews' ? 'views' : id]) || 0), 0);
  };

  // keuze: { locs: ['hg', …], plats: ['facebook', …] }
  function voor({ locs, plats }) {
    const accs = locs.flatMap((l) => plats.map((p) => ({ l, p, k: `${l}|${p}` })));
    const actief = (key) => accs.filter((a) => begin[a.k] && key >= begin[a.k]);
    const fullDays = Math.max(0, ...accs.map((a) => am.get(`${a.k}|${now}`)?.full_days || 0));

    // Eén maandcijfer (volgers, weergaven of bereik) van één account: Meta, anders met de hand bijgehouden.
    // Een account dat er nog niet was, had er 0.
    function uitMeta(id, a, key) {
      if (key < BEGIN[a.p][id]) return null;
      const r = am.get(`${a.k}|${key}`);
      const v = id === 'followers' ? r?.followers_end : id === 'views' ? (r && r.complete !== false ? r.views : null) : mt.get(`${a.k}|${key}`)?.reach;
      return known(v) ? Number(v) : null;
    }
    const metDeHand = (id, a, key) => { const v = mh.get(`${a.k}|${key}`)?.[id]; return known(v) && uitMeta(id, a, key) === null ? Number(v) : null; };
    const cijfer = (id, a, key) => (begin[a.k] && key < begin[a.k] ? 0 : uitMeta(id, a, key) ?? metDeHand(id, a, key));
    // Zit er in deze maand een met de hand bijgehouden cijfer dat we ook echt tonen?
    const handmatig = (y, m) => ['followers', 'views', 'reach'].some((id) => month(id, y, m) !== null && accs.some((a) => metDeHand(id, a, ym(y, m)) !== null));
    // Eerste maand waarvoor dit cijfer er is, als "2025-03".
    function vanaf(id) {
      for (let y = 2024; y <= nowY; y++) for (let m = 0; m < 12; m++) if (month(id, y, m) !== null) return ym(y, m);
      return null;
    }

    // `dag`: alleen de posts t/m die dag van de maand.
    function month(id, y, m, dag = 0) {
      const key = ym(y, m);
      if (key > now) return null;
      const aan = actief(key);
      if (!aan.length) return null;
      if (['followers', 'views', 'reach'].includes(id)) return sumStrict(accs.map((a) => cijfer(id, a, key)));
      if (id === 'pviews' && aan.some((a) => key < POSTWEERGAVEN(a.l, a.p))) return null;
      const list = aan.flatMap((a) => cel.get(`${a.k}|${key}`) || []).filter((p) => !dag || Number(p.published_local.slice(8, 10)) <= dag);
      if (['likes', 'comments'].includes(id) && list.length && !dekking(list, id).genoeg) return null;
      return tel(list, id);
    }

    // Weergaven van dag 1 t/m n van een maand, om eerlijk met de lopende maand te vergelijken.
    function eersteDagen(y, m, n) {
      if (!n) return null;
      return sumStrict(accs.map((a) => {
        const list = data.days?.get(`${a.k}|${ym(y, m)}`) || [], tot = Math.min(n, daysInMonth(ym(y, m)));
        let s = 0;
        for (let i = 0; i < tot; i++) { if (!known(list[i])) return null; s += list[i]; }
        return s;
      }));
    }
    const deel = (id, y, m) => (id === 'views' ? eersteDagen(y, m, fullDays) : month(id, y, m, postDag));

    const maanden = (y) => Array.from({ length: y === nowY ? nowM + 1 : 12 }, (_, m) => m);
    // Gemiddeld bereik per volle maand, over de maanden die in elk van de jaren compleet zijn.
    function avgReach(y, others = []) {
      others = others.filter((q) => MND12.some((m) => month('reach', q, m) !== null));
      const w = MND12
        .filter((m) => [y, ...others].every((q) => !(q === nowY && m === nowM) && month('reach', q, m) !== null)).map((m) => month('reach', y, m));
      return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
    }
    function year(id, y) {
      if (y > nowY) return null;
      // Begin van de maand: nog geen stand of volledige dag. Dan telt het jaar t/m de vorige maand.
      if (id === 'followers') return month(id, y, y === nowY ? nowM : 11) ?? (y === nowY && nowM ? month(id, y, nowM - 1) : null);
      if (id === 'reach') return y < 2026 ? null : avgReach(y);
      // Weergaven: maanden van vóór de start van het account tellen niet mee.
      const v = maanden(y).filter((m) => id !== 'views' || actief(ym(y, m)).length).map((m) => month(id, y, m));
      if (id === 'views') return sumStrict(y === nowY && v.length > 1 && v.at(-1) === null ? v.slice(0, -1) : v);
      if (id === 'pviews' && y < 2025) return null;
      if (['likes', 'comments'].includes(id)) {
        const lijst = posts([y], null);
        if (lijst.length && !dekking(lijst, id).genoeg) return null;
      }
      const w = v.filter((x) => x !== null);
      return w.length ? w.reduce((a, b) => a + b, 0) : null;
    }
    // Waarde van een heel jaar (m = null) of een maand. `part`: alleen dezelfde dagen als de lopende maand.
    function value(id, y, m, { part = false, others = [] } = {}) {
      if (id === 'reach' && m === null) return avgReach(y, others);
      if (!part || id === 'followers' || id === 'reach') return m === null ? year(id, y) : month(id, y, m);
      if (m !== null) return deel(id, y, m);
      const voorAf = Array.from({ length: nowM }, (_, q) => month(id, y, q));
      const laatste = deel(id, y, nowM);
      if (id === 'views') return sumStrict(laatste === null && voorAf.length ? voorAf : [...voorAf, laatste]);
      const w = [...voorAf, laatste].filter((x) => x !== null);
      return w.length ? w.reduce((a, b) => a + b, 0) : null;
    }
    // Aantal dagen van een periode; van de lopende maand alleen de dagen die voorbij zijn.
    function dagen(y, m, part = false) {
      const run = part || (y === nowY && (m === null || m === nowM));
      if (m !== null) return run ? Math.min(postDag, daysInMonth(ym(y, m))) : daysInMonth(ym(y, m));
      if (!run) return Array.from({ length: 12 }, (_, q) => daysInMonth(ym(y, q))).reduce((a, b) => a + b, 0);
      return Array.from({ length: nowM }, (_, q) => daysInMonth(ym(y, q))).reduce((a, b) => a + b, 0) + Math.min(postDag, daysInMonth(ym(y, nowM)));
    }
    // Weergaven per post of posts per week over een of meer perioden [jaar, maand of null].
    function gemiddeld(id, perioden, part = false) {
      // Weergaven per post: over alle posts van de perioden samen, met de 90%-regel.
      if (id === 'pviews') {
        const erbij = (p, m) => {   // `part`: alleen dezelfde dagen als de lopende maand
          const pm = Number(p.published_local.slice(5, 7)) - 1, opTijd = Number(p.published_local.slice(8, 10)) <= postDag;
          return !part || (m !== null ? opTijd : pm < nowM || (pm === nowM && opTijd));
        };
        const lijst = perioden.flatMap(([y, m]) => posts([y], m).filter((p) => erbij(p, m)));
        const { met, genoeg } = dekking(lijst, 'views');
        return genoeg ? met.reduce((s, p) => s + Number(p.views), 0) / met.length : null;
      }
      let a = 0, b = 0, ok = false;
      for (const [y, m] of perioden) {
        const n = value('posts', y, m, { part });
        if (n === null) continue;
        ok = true; a += n; b += dagen(y, m, part) / 7;
      }
      return ok && b ? a / b : null;
    }
    // Losse posts van de gekozen jaren (en maand).
    function posts(jaren, m) { return rows.filter((p) => locs.includes(p.location_id) && plats.includes(p.platform) &&
      jaren.includes(Number(p.published_local.slice(0, 4))) && (m === null || Number(p.published_local.slice(5, 7)) - 1 === m)); }
    return { month, year, value, vanaf, handmatig, avgReach, gemiddeld, dagen, posts, fullDays, postDag };
  }

  // Eerste jaar in de jarenrij. Bij alle locaties samen het beginjaar van Hans & Grietje:
  // daarvoor was er alleen Kabouterbos met een enkele post.
  function eersteJaar(locs, plats) {
    const van = (l) => plats.map((p) => begin[`${l}|${p}`]).filter(Boolean).sort()[0];
    const start = locs.length > 1 && locs.includes('hg') ? van('hg') : locs.map(van).filter(Boolean).sort()[0];
    return start ? Number(start.slice(0, 4)) : nowY;
  }
  return { voor, eersteJaar, nowY, nowM, begin };
}

// Vloeiende lijn door elk punt, zonder boven of onder de echte waarden uit te komen (monotone cubic).
export function smooth(p) {
  const n = p.length;
  if (n < 2) return n ? `M${p[0][0]} ${p[0][1]}` : '';
  const sl = [], t = [];
  for (let i = 0; i < n - 1; i++) sl.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) { const a = sl[i - 1], b = sl[i]; t.push(i === 0 ? b : i === n - 1 ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b)); }
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    d += ` C${[p[i][0] + h, p[i][1] + t[i] * h, p[i + 1][0] - h, p[i + 1][1] - t[i + 1] * h, p[i + 1][0], p[i + 1][1]].map((x) => +x.toFixed(1)).join(' ')}`;
  }
  return d;
}
