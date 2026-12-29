// =====================================================================
// Scherm: Data-overzicht, de startpagina (ontwerp H, december 2026).
// Volgorde: grafiekblok met alle keuzes en de tegels · beste en slechtste posts ·
// weergaven per post en posts per week · beste momenten · wat werkt per soort post.
// Alles volgt dezelfde keuze. Rekenwerk staat in historie.js; hier alleen de weergave.
// Adres: #/data/hg?j=2026&m=11&v=jaar&p=instagram&lijn=likes
//   j: jaren (zie jaren.js) · m: maand · v: vergelijken met "vorige" maand of "jaar" ervoor
//   p: kanaal · g: "een" = alles in één grafiek, anders losse grafieken · lijn: daarin één cijfer uitlichten · rang: posts op interacties (standaard), reach of views
// =====================================================================
import { loc, bestMoments, WEEKDAYS, SLOTS, byType, autoInsights, dayLabel, TYPE_LABEL, TYPE_PLURAL, PLATFORM_LABEL, collabPosts, ownCollabLinks } from '../data.js';
import { maakHistorie, LIJNEN, ym } from '../historie.js';
import { dekking } from '../begindata.js';
import { MON, MAAND, currentMonth } from '../components/periode.js';
import { parseJaren, periodeTekst, JarenRij, MaandenRij } from '../components/jaren.js';
import { LocatieChips, Segment, LOCATIE_KLEUR } from '../components/keuze.js';
import { Lijnen, LosseGrafieken, Staafjes } from '../components/lijnen.js';
import { DownloadKnop } from '../components/download.js';
import { esc, attr, nl } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'bb', 'hbvp'];
const RANG = [[null, 'Interacties'], ['views', 'Weergaven'], ['reach', 'Bereik']];
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pick = (q, key, list, def) => (list.includes(q.get(key)) ? q.get(key) : def);

// Eén historie per geladen dataset; na "Nu ophalen" is `data` een nieuw object.
const CACHE = new WeakMap();
export function historieVan(data, now = currentMonth()) {
  const c = CACHE.get(data);
  if (c?.now === now) return c.h;
  const h = maakHistorie(data, now);
  CACHE.set(data, { now, h });
  return h;
}

export function renderData({ data, location, query, now = currentMonth() }) {
  const h = historieVan(data, now), { nowY, nowM } = h;
  const allowed = ORDER.filter((id) => data.allowed.includes(id));
  const locs = location === 'alle' ? allowed : [location];
  const platform = pick(query, 'p', ['samen', 'facebook', 'instagram'], 'samen');
  const plats = platform === 'samen' ? ['facebook', 'instagram'] : [platform];
  const k = h.voor({ locs, plats });
  const eerste = h.eersteJaar(locs, plats);
  const keuze = parseJaren(query, { eerste, laatste: nowY });
  const { jaren, maand: M } = keuze;
  const alle = !jaren.length, multi = jaren.length > 1, single = jaren.length === 1, yr = jaren.at(-1);
  const JAREN = Array.from({ length: nowY - eerste + 1 }, (_, i) => eerste + i);
  const perJaar = alle || jaren.length > 4;   // 5 jaren of meer: één punt per jaar
  const v = single ? pick(query, 'v', M === null ? ['jaar'] : ['vorige', 'jaar'], 'geen') : 'geen';
  const los = query.get('g') !== 'een';
  const focus = los ? -1 : LIJNEN.findIndex((l) => l.id === query.get('lijn'));
  const metVorig = los && v === 'jaar' && !perJaar;   // elk cijfer met vorig jaar als stippellijn
  const plaats = location === 'alle' ? 'Alle locaties' : loc(location).short;
  const kanaal = platform === 'samen' ? 'Facebook en Instagram' : PLATFORM_LABEL[platform];
  const periode = periodeTekst(keuze);

  // ---------- grafiek ----------
  // Elke kolom is een periode: [jaar, maand of null].
  const kol = alle ? JAREN.map((y) => [y, null]) : perJaar ? jaren.map((y) => [y, M]) : jaren.flatMap((y) => MON.map((_, m) => [y, m]));
  const waarde = (id, [y, m]) => (m === null ? k.year(id, y) : k.month(id, y, m));
  const naam = ([y, m]) => (m === null ? String(y) : `${MAAND[m]} ${y}`);
  const loopt = ([y, m]) => y === nowY && (m === null || m === nowM);
  const sinds = (id) => { const s = k.vanaf(id); return s ? `${MAAND[Number(s.slice(5)) - 1]} ${s.slice(0, 4)}` : 'nog onbekend'; };
  const handKol = kol.map(([y, m]) => m !== null && k.handmatig(y, m));
  const nuNoot = `Loopt nog: posts t/m ${k.postDag} ${MON[nowM]}${k.fullDays ? `, weergaven t/m ${k.fullDays} ${MON[nowM]}` : ''}`;
  const waarom = (id, [y, m]) => (id === 'views' && m === null && y === 2025 ? 'niet compleet' : id === 'reach' && m === null && y < 2026 ? 'vanaf 2026' : y === nowY && m > nowM ? 'komt nog' : ['followers', 'views', 'reach'].includes(id) ? 'onbekend' : '–');
  const schim = focus >= 0 && v === 'jaar' && !perJaar ? { label: `${LIJNEN[focus].label} ${yr - 1}`, waarden: MON.map((_, m) => k.month(LIJNEN[focus].id, yr - 1, m)) } : null;
  const grafiek = (los ? LosseGrafieken : Lijnen)({
    kolommen: kol.map((p, j) => ({ jaar: p[0], naam: cap1(naam(p)), loopt: loopt(p),
      label: perJaar ? String(p[0]) : jaren.length > 2 && p[1] % 3 ? '' : MON[p[1]], vet: !perJaar && p[1] === M,
      noot: handKol[j] ? 'Deels met de hand bijgehouden, want Meta geeft deze maand niet meer' : loopt(p) ? nuNoot : p[0] === nowY && p[1] > nowM ? 'Deze maand komt nog' : perJaar ? 'Klik voor de maanden' : 'Klik om deze maand te kiezen',
      set: perJaar ? { j: String(p[0]), m: null, v: null } : p[1] === M ? { m: null, v: null } : { m: p[1] + 1 } })),
    lijnen: LIJNEN.map((l) => ({ ...l, waarden: kol.map((p) => waarde(l.id, p)), vorig: metVorig ? MON.map((_, m) => k.month(l.id, yr - 1, m)) : null, onbekend: (j) => waarom(l.id, kol[j]) })),
    focus, schim, vorigNaam: metVorig ? String(yr - 1) : '', jaarblokken: !perJaar && multi ? jaren : [], banden: M === null || perJaar ? [] : jaren.map((_, n) => n * 12 + M),
    ariaLabel: `${LIJNEN.map((l) => l.label.toLowerCase()).join(', ')} van ${plaats}, ${periode}, ${los ? 'elk in een eigen grafiek' : 'elke lijn op een eigen schaal'}`
  });
  const subtitel = `${alle ? 'Totalen per jaar. Kies één of meer jaren.' : perJaar ? (M === null ? 'Totalen per jaar van de gekozen jaren.' : `De maand ${MAAND[M]} in de gekozen jaren.`) : `Totalen per maand in ${periodeTekst({ jaren, maand: null })}.`}${los ? ` Elk cijfer heeft een eigen grafiek met een eigen as.${metVorig ? ` De stippellijn is ${yr - 1}.` : ''}` : ' Elke lijn heeft een eigen schaal: bovenaan is het hoogste punt, onderaan is nul.'}`;
  const lijnKnop = (id, label, kleur, on) => `<button type="button" class="lijnknop" aria-pressed="${on}" ${on ? `style="border-color:${kleur}"` : ''} data-set="${attr({ lijn: id })}"><i style="background:${kleur}"></i>${esc(label)}</button>`;
  const lijnRij = `<div class="frow">${Segment({ label: 'Weergave van de grafiek', key: 'g', options: [[null, 'Losse grafieken'], ['een', 'Alles in één grafiek']], current: los ? null : 'een' })}
    ${los ? '' : `<div class="jrow lijnrij" role="group" aria-label="Lijnen">${lijnKnop(null, 'Alles', '#2B1E3F', focus < 0)}${LIJNEN.map((l, i) => lijnKnop(l.id, l.label, l.kleur, i === focus)).join('')}</div>
    <span class="small muted">${v === 'jaar' && focus < 0 ? `Kies één lijn om ook ${yr - 1} in de grafiek te zien` : 'Kies alles, of één lijn om die uit te lichten'}</span>`}</div>`;
  const noot = [
    'Weergaven is alles wat er op de pagina bekeken is, ook verhalen en oudere posts, net als in Business Suite.',
    `Te zien vanaf: weergaven ${sinds('views')}, volgers ${sinds('followers')}, bereik ${perJaar && M === null ? '2026, als gemiddelde per maand' : sinds('reach')}.`,
    handKol.some(Boolean) ? 'Oudere maanden die Meta niet meer geeft, zijn met de hand bijgehouden door marketing. Dat staat erbij als je een maand aanwijst.' : '',
    los ? 'De as van volgers begint niet bij nul, zodat je de groei ziet.' : '',
    platform === 'samen' || locs.length > 1 ? 'Bereik is opgeteld: wie meer accounts ziet, telt vaker mee.' : '',
    platform === 'samen' ? 'Een post die op beide kanalen staat, telt twee keer.' : '',
    location === 'bb' && platform !== 'instagram' ? 'Tot december 2023 zijn dit de cijfers van de vorige eigenaren.' : ''
  ].filter(Boolean).join(' ');

  // ---------- tegels ----------
  const runs = yr === nowY && (M === null || M === nowM);   // de lopende maand zit in de keuze
  const cy = v === 'geen' ? null : v === 'jaar' ? [yr - 1, M] : M === 0 ? [yr - 1, 11] : [yr, M - 1];
  const kortP = ([y, m]) => (m === null ? String(y) : `${MON[m]} ${y}`);
  const val = (id, y, m, part = false) => k.value(id, y, m, { part, others: cy ? [y === yr ? cy[0] : yr] : jaren });
  const cijfers = alle ? [] : LIJNEN.map((l) => {
    const a = val(l.id, yr, M), b = cy ? val(l.id, cy[0], cy[1], runs) : null;
    const geenVerschil = l.id === 'reach' && M !== null && runs;   // bereik van een halve maand is niet te vergelijken
    return { l, a, b, d: a === null || b === null || geenVerschil ? null : a - b, reeks: multi ? [...jaren].reverse().map((y) => [y, val(l.id, y, M)]) : [] };
  });
  const tegel = ({ l, a, b, d, reeks }) => {
    const top = Math.max(1, a || 0, b || 0, ...reeks.map((q) => q[1] || 0));
    const leeg = (y) => (l.id === 'views' && M === null && y === 2025 ? 'niet compleet' : 'onbekend');
    const staaf = (x, [y, m], kleur) => `<div><div class="t-rij"><span>${esc(kortP([y, m]))}</span><b>${x === null ? leeg(y) : nl(Math.round(x))}</b></div><div class="t-baan"><div style="width:${((x || 0) / top * 100).toFixed(1)}%;background:${kleur}"></div></div></div>`;
    const teken = d > 0 ? '+' : '−';
    const verschil = d === null ? '' : Math.round(d) === 0 ? 'gelijk' : l.id === 'followers' || b < 20 ? `${teken}${nl(Math.abs(Math.round(d)))}` : `${teken}${nl(Math.round(Math.abs(d) / b * 100))}%`;
    return `<div class="tegel"><span class="t-label"><i style="background:${l.kleur}"></i>${esc(l.label)}</span>
      <span class="t-kop"><b class="t-waarde">${a === null ? leeg(yr) : nl(Math.round(a))}</b>${verschil ? `<b class="${d > 0 ? 't-op' : d < 0 ? 't-neer' : 'muted'}">${verschil}</b>` : ''}</span>
      ${multi ? reeks.map(([y, x], n) => staaf(x, [y, M], n ? l.licht : l.kleur)).join('') : cy ? staaf(a, [yr, M], l.kleur) + staaf(b, cy, l.licht) : ''}</div>`;
  };
  const tegelTitel = alle ? '' : `${multi ? (M === null ? 'De gekozen jaren naast elkaar' : `${cap1(MAAND[M])} in de gekozen jaren`) : cap1(periode) + (cy ? ` vergeleken met ${cy[1] === null ? cy[0] : `${MAAND[cy[1]]} ${cy[0]}`}` : '')}, ${kanaal}`;
  const nuMaand = `${cap1(MAAND[nowM])} ${nowY} loopt nog`;
  const tegelNoot = [
    runs && cy ? `${nuMaand}, dus we vergelijken met dezelfde dagen: tot en met de ${k.postDag}e${k.fullDays ? `, en bij weergaven tot en met de ${k.fullDays}e` : ''}. Nieuwe posts krijgen er nog weergaven en likes bij.`
      : runs ? `${nuMaand}: posts tot en met de ${k.postDag}e${k.fullDays ? `, weergaven tot en met de ${k.fullDays}e` : ''}.` : '',
    'Volgers is de stand aan het eind van de periode.',
    M === null && platform !== 'facebook' && (jaren.includes(2025) || cy?.[0] === 2025) && k.year('views', 2025) === null ? 'Weergaven van heel 2025 ontbreken, omdat Instagram pas in maart 2025 begint.' : '',
    M === null ? `Bereik is het gemiddelde per maand${cy || multi ? ', over de maanden die in elk gekozen jaar bekend zijn' : ''}.` : '',
    M !== null && cy && runs ? 'Bereik van deze maand is nog niet compleet, dus daar staat geen verschil bij.' : ''
  ].filter(Boolean).join(' ');
  const tegels = alle ? '' : `<div class="tegels-blok"><h3>${esc(tegelTitel)}</h3><div class="tegels">${cijfers.map(tegel).join('')}</div><p class="small muted">${esc(tegelNoot)}</p></div>`;

  // ---------- beste en slechtste posts ----------
  const posts = k.posts(alle ? JAREN : jaren, M);
  const I = (p) => Number(p.interactions) || 0;
  const best = [...posts].sort((a, b) => I(b) - I(a) || a.published_local.localeCompare(b.published_local));
  // Samenwerkingen op een ander account doen mee bij de beste posts (met label), niet bij de slechtste:
  // het zijn niet onze eigen posts. Bereik geeft Meta er niet van, dus daar vallen ze vanzelf af.
  const rang = pick(query, 'rang', ['reach', 'views'], 'interactions'), R = (p) => Number(p[rang]);
  const bekend = (p) => p[rang] !== null && p[rang] !== undefined;
  const dekR = dekking(posts, rang), dekB = dekking(posts, 'reach');
  // Uitleg bij de 90%-regel: van hoeveel posts het cijfer bekend is.
  const teWeinig = (d, wat) => `Te weinig gegevens: ${wat} is van ${nl(d.met.length)} van de ${nl(d.totaal)} posts bekend, en dat moet minstens 90% zijn.`;
  const maanden = (alle ? JAREN : jaren).flatMap((y) => (M === null ? MON.map((_, m) => ym(y, m)) : [ym(y, M)]));
  const samen = platform === 'facebook' ? [] : collabPosts(data.collabs, { locations: locs, months: maanden });
  const eigenSamen = ownCollabLinks(data.collabs);
  const top3 = (dekR.genoeg || !posts.length ? [...posts, ...samen] : []).filter(bekend).sort((a, b) => R(b) - R(a) || a.published_local.localeCompare(b.published_local)).slice(0, 3);
  const slecht = (dekR.genoeg ? posts : []).filter((p) => bekend(p) && !top3.includes(p)).sort((a, b) => R(a) - R(b) || (Number(a.views) || 0) - (Number(b.views) || 0) || b.published_local.localeCompare(a.published_local)).slice(0, 3);
  const samenTag = (p) => (p.is_collab || eigenSamen.has(p.permalink) ? `<span class="adtag samen">SAMENWERKING${p.is_collab && p.username ? ` · @${esc(p.username)}` : ''}</span>` : '');
  const tekst = (p) => String(p.caption || '').replace(/\s+/g, ' ').trim() || 'Post zonder tekst';
  const item = (p, i) => {
    const feit = [[p.reach, 'bereik'], [p.views, 'weergaven'], [p.interactions, I(p) === 1 ? 'interactie' : 'interacties']].filter(([x]) => x !== null && x !== undefined);
    return `<div class="top-item"><span class="rk-n" style="color:${LOCATIE_KLEUR[p.location_id].opLicht}">${i + 1}</span>
      <div class="thumbbox" aria-hidden="true">${esc(TYPE_LABEL[p.media_type] || '')}${p.thumbnail_url ? `<img src="${esc(p.thumbnail_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</div>
      <div class="top-tekst"><span class="meta">${samenTag(p)}${esc((p.locations || [p.location_id]).map((id) => loc(id).short).join(' en '))} · ${PLATFORM_LABEL[p.platform]} · ${esc(dayLabel(p))} ${p.published_local.slice(0, 4)}</span>
        ${p.permalink ? `<a class="cap" href="${esc(p.permalink)}" target="_blank" rel="noopener" title="${esc(tekst(p))}">${esc(tekst(p))}</a>` : `<span class="cap">${esc(tekst(p))}</span>`}
        <span class="nums">${feit.map(([x, t]) => `<b>${nl(x)}</b> ${t}`).join(' · ')}</span></div></div>`;
  };
  const kortPeriode = periodeTekst(keuze, true);
  const lijst = (titel, items, leeg) => `<section class="card toplist"><h2>${titel} · ${esc(kortPeriode)}</h2>${items.length ? items.map(item).join('') : `<p class="small muted">${leeg}</p>`}</section>`;
  const n3 = top3.length;
  const geenRang = posts.length ? `${teWeinig(dekR, { reach: 'het bereik', views: 'het aantal weergaven', interactions: 'het aantal interacties' }[rang])}${rang === 'interactions' ? '' : ' Kies een latere periode of rangschik op interacties.'}` : 'Geen posts in deze periode.';
  const naarPosts = new URLSearchParams({ j: alle ? 'alle' : jaren.join(','), ...(M === null ? {} : { m: String(M + 1) }), ...(platform === 'samen' ? {} : { p: platform }) });

  // ---------- weergaven per post en posts per week ----------
  const nu = alle ? JAREN.map((y) => [y, null]) : jaren.map((y) => [y, M]);
  const f1 = (x) => (x === null ? 'onbekend' : x < 10 ? nl(x, 1) : nl(Math.round(x)));
  const gem = [['pviews', 'Weergaven per post', LIJNEN[1]], ['week', 'Posts per week', LIJNEN[5]]].map(([id, label, l]) => {
    const g = k.gemiddeld(id, nu), oud = cy ? k.gemiddeld(id, [cy], runs) : null, d = g !== null && oud ? Math.round((g / oud - 1) * 100) : null;
    return `<div class="tegel"><span class="t-label"><i style="background:${l.kleur}"></i>${label}</span>
      <span class="t-kop"><b class="t-waarde">${g === null && posts.length ? 'te weinig gegevens' : f1(g)}</b>${d === null ? '' : `<b class="${d > 0 ? 't-op' : d < 0 ? 't-neer' : 'muted'}">${d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}% t.o.v. ` : 'gelijk aan '}${esc(kortP(cy))}</b>`}</span>
      ${Staafjes({ kleur: l.kleur, licht: l.licht, fmt: f1, ariaLabel: `${label}, ${plaats}, ${periode}`,
        staven: kol.map((p) => ({ v: k.gemiddeld(id, [p]), naam: cap1(naam(p)), licht: !perJaar && M !== null && p[1] !== M,
          x: perJaar ? String(p[0]) : kol.length <= 12 ? MON[p[1]] : p[1] === 0 ? String(p[0]) : '' })) })}</div>`;
  }).join('');

  // ---------- beste momenten en soort post (met de 90%-regel) ----------
  const metBereik = dekB.genoeg ? dekB.met : [];
  const geenBereik = `<p class="empty">${posts.length ? `${teWeinig(dekB, 'het bereik')} Bereik per post klopt op Instagram vanaf januari 2025 en op Facebook vanaf mei 2025.` : 'Geen posts in deze periode.'}</p>`;
  const moments = bestMoments(metBereik);
  const goed = moments.flatMap((row, d) => row.map((c, s) => ({ ...c, d, s }))).filter((c) => c.n >= 5).sort((a, b) => b.avg - a.avg);
  const maxAvg = Math.max(1, ...goed.map((c) => c.avg));
  const heat = moments.map((row, d) => `<span class="hm-day">${WEEKDAYS[d]}</span>${row.map((c, s) => {
    const label = `${WEEKDAYS[d]} ${SLOTS[s].label.toLowerCase()}: ${c.n ? `gemiddeld ${nl(c.avg)} bereik, ${c.n} ${c.n === 1 ? 'post' : 'posts'}` : 'geen posts'}`;
    if (!c.n) return `<div class="hm-cell none" title="${esc(label)}">–</div>`;
    const txt = c.avg >= 1000 ? `${nl(c.avg / 1000, 1)}k` : nl(c.avg);
    if (c.n < 5) return `<div class="hm-cell weak" title="${esc(label)}">${txt}</div>`;
    const t = Math.min(1, c.avg / maxAvg);
    return `<div class="hm-cell" title="${esc(label)}" style="background:rgba(200,40,60,${(0.12 + t * 0.78).toFixed(2)});color:${t > 0.55 ? '#FFFFFF' : '#2B1E3F'}">${txt}</div>`;
  }).join('')}`).join('');
  const types = byType(metBereik), maxT = Math.max(1, ...types.map((t) => t.avgReach));
  const typeRows = types.map((t) => `<div class="type-row"><span class="b">${esc(TYPE_PLURAL[t.type] || t.label)} <span class="muted n">· ${nl(t.count)}</span></span>
      <div class="hbar"><div style="width:${((t.avgReach / maxT) * 100).toFixed(1)}%"></div></div><span class="r b">${nl(Math.round(t.avgReach))}</span></div>`).join('');
  // Per locatie: het aandeel in het opgetelde bereik van deze periode.
  const perLoc = locs.length > 1 && single && !(runs && M !== null) ? locs.map((id) => ({ name: loc(id).name, k: { reach: h.voor({ locs: [id], plats }).value('reach', yr, M), er: null } })) : [];
  const totReach = perLoc.length && perLoc.every((x) => x.k.reach !== null) ? perLoc.reduce((a, x) => a + x.k.reach, 0) : null;
  const rc = cijfers.find((c) => c.l.id === 'reach');
  const viel = [
    ...(goed.length > 1 ? [`Posts op ${['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'][goed[0].d]}${goed[0].s === 0 ? 'ochtend' : goed[0].s === 1 ? 'middag' : 'avond'} haalden gemiddeld het meeste bereik: ${nl(goed[0].avg)} per post.`] : []),
    ...autoInsights({ posts: metBereik, locations: totReach ? perLoc : [], total: totReach ? { reach: totReach, er: null } : null,
      cmp: rc && rc.d !== null ? { c: { reach: rc.a }, p: { reach: rc.b }, scope: {} } : null, cmpLabel: cy ? (cy[1] === null ? String(cy[0]) : `${MAAND[cy[1]]} ${cy[0]}`) : '' })
  ].slice(0, 4);

  // ---------- download ----------
  const make = () => {
    const vol = (x) => (x === null ? 'onbekend' : Math.round(x));
    const bestand = `data-overzicht ${plaats.replace(/&/g, 'en')} ${platform === 'samen' ? '' : `${kanaal} `}${periode.replace(/,/g, '')}.xlsx`;
    const sub = `${kanaal} · ${periode} · gedownload op ${new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}`;
    return {
      filename: bestand, melding: `Gedownload: ${plaats}, ${periode} (Excel).`,
      sheets: [
        { name: perJaar ? 'Per jaar' : 'Per maand', titel: `${plaats}: cijfers ${perJaar ? 'per jaar' : 'per maand'}`, sub, rows: kol.map((p, j) => [p, handKol[j]]).filter(([[y, m]]) => !(y === nowY && m > nowM)).map(([p, hand]) => ({ Periode: cap1(naam(p)), ...Object.fromEntries(LIJNEN.map((l) => [l.id === 'reach' && p[1] === null ? 'Bereik (gem. per maand)' : l.label, vol(waarde(l.id, p))])), 'Loopt nog': loopt(p) ? 'ja' : '', ...(handKol.some(Boolean) ? { 'Deels met de hand bijgehouden': hand ? 'ja' : '' } : {}) })) },
        ...(cy ? [{ name: 'Vergelijking', titel: `${plaats}: ${tegelTitel}`, sub: tegelNoot, rows: cijfers.map((c) => ({ Cijfer: c.l.label, [cap1(kortP([yr, M]))]: vol(c.a), [cap1(kortP(cy))]: vol(c.b), Verschil: c.d === null ? '' : { v: Math.round(c.d), s: 'verschil' }, 'Verschil %': c.d === null || !c.b ? '' : { v: c.d / c.b, s: 'procent' } })) }] : []),
        { name: 'Posts', titel: `${plaats}: ${nl(best.length)} posts`, sub: `${sub} · meeste interacties bovenaan`, breed: { Post: 60 }, rows: best.map((p) => ({ Datum: p.published_local.slice(0, 16).replace('T', ' '), Locatie: loc(p.location_id).name, Kanaal: PLATFORM_LABEL[p.platform], Soort: TYPE_LABEL[p.media_type] || '', Post: tekst(p),
          Bereik: p.reach ?? 'onbekend', Weergaven: p.views ?? 'onbekend', Interacties: I(p), Likes: p.likes, Opmerkingen: p.comments, Link: p.permalink || '' })) },
        { name: 'Uitleg', titel: 'Uitleg bij de cijfers', sub, breed: { Uitleg: 130 }, rows: noot.split(/(?<=\.) /).map((t) => ({ Uitleg: t })) }
      ]
    };
  };

  const vergelijk = single ? `<div class="vgl"><span class="b">Vergelijk met</span>${Segment({ label: 'Vergelijken', key: 'v', current: v === 'geen' ? null : v,
    options: M === null ? [[null, 'Niets'], ['jaar', 'Vorig jaar']] : [[null, 'Niets'], ['vorige', 'Vorige maand'], ['jaar', 'Zelfde maand vorig jaar']] })}</div>`
    : '<span class="small muted">De gekozen jaren staan onder de grafiek naast elkaar</span>';

  return `
  <section class="card hist" aria-label="Cijfers door de jaren heen">
    <div class="split"><div><h2>${esc(plaats)} door de jaren heen</h2><p class="muted h-sub">${esc(subtitel)}</p></div>${DownloadKnop({ id: 'data', make })}</div>
    ${JarenRij({ keuze, eerste, laatste: nowY })}
    ${MaandenRij({ keuze, tot: { jaar: nowY, maand: nowM }, rechts: vergelijk })}
    <div class="frow">
      ${Segment({ label: 'Kanaal', key: 'p', options: [['samen', 'Beide'], ['facebook', 'Facebook'], ['instagram', 'Instagram']], current: platform })}
      ${LocatieChips({ locations: allowed.map(loc), current: location })}
    </div>
    ${lijnRij}
    ${grafiek}
    <p class="small muted">${esc(noot)} <a href="#/regelboek">Alle regels</a></p>
    ${tegels}
  </section>

  <div class="sect-head"><h2>Beste en slechtste posts</h2><div class="rk"><span class="small muted">Rangschikken op</span>${Segment({ label: 'Rangschikken op', key: 'rang', options: RANG, current: rang === 'interactions' ? null : rang })}</div></div>
  <div class="grid2 start onder">
    ${lijst(n3 === 1 ? 'Beste post' : `Beste ${n3 || 3} posts`, top3, geenRang)}
    ${lijst(slecht.length === 1 ? 'Slechtste post' : `Slechtste ${slecht.length || 3} posts`, slecht, n3 ? 'Niet meer posts in deze periode.' : geenRang)}
  </div>
  <p class="small muted onder">${{ interactions: 'Op volgorde van interacties: likes, opmerkingen, gedeeld en opgeslagen samen.', views: 'Op volgorde van weergaven.', reach: 'Op volgorde van bereik.' }[rang]} ${rang === 'reach' ? 'Samenwerkingen op een ander account doen hier niet mee: Meta geeft er geen bereik van.' : 'Samenwerkingen op een ander account doen mee bij de beste posts, niet bij de slechtste.'}${rang === 'views' ? ' Van samenwerkingen zijn weergaven alleen bij reels bekend.' : ''}${runs && !alle ? ' Posts van de laatste dagen staan soms laag omdat ze nog cijfers krijgen.' : ''} <a href="#/posts/${location}?${naarPosts}">Alle posts van deze periode bekijken</a></p>

  <section class="card"><div class="card-head"><h2>Weergaven per post en posts per week</h2><span class="small muted">${esc(plaats)} · ${esc(kanaal)} · ${esc(periode)}</span></div>
    <div class="grid2">${gem}</div>
    <p class="small muted">Weergaven per post telt alleen de posts zelf. Je ziet het als het van minstens 90% van de posts bekend is, meestal vanaf 2025. In de grafiek bovenaan telt de hele pagina mee. Eén post die het heel goed doet, trekt het gemiddelde omhoog.</p></section>

  <section class="grid2 start">
    <div class="card">
      <div class="card-head"><h2>Beste momenten om te posten</h2><span class="small muted">${esc(plaats)} · ${esc(periode)}</span></div>
      ${metBereik.length ? `<div class="heat"><span></span>${SLOTS.map((s) => `<span class="hm-head">${s.label}</span>`).join('')}${heat}</div>
      <p class="small muted">Gemiddeld bereik per post. Vakjes met een stippelrand: minder dan 5 posts, nog niet betrouwbaar.${M === null ? '' : ' Kies een heel jaar voor een beter beeld.'}</p>` : geenBereik}
    </div>
    <div class="card">
      <div class="card-head"><h2>Wat werkt per soort post</h2><span class="small muted">${esc(periode)} · gem. bereik per post</span></div>
      ${metBereik.length ? typeRows : geenBereik}
      <div class="insights"><h3>Wat viel op</h3>
        ${viel.length ? `<ul>${viel.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '<p class="small muted">Nog niet genoeg gegevens.</p>'}</div>
    </div>
  </section>`;
}
