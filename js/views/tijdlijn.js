// Schermen: Tijdlijn (ontwerp F) en Regelboek (ontwerp J). Vaste inhoud uit tijdlijndata.js.
// Adressen: #/tijdlijn/hg?soort=growth   #/regelboek?soort=meta
import { GEBEURTENISSEN, ACCOUNTS, VERANDERINGEN, BRUIKBAAR, REGELS } from '../tijdlijndata.js';
import { loc, PLATFORM_LABEL } from '../data.js';
import { LocatieChips, LOCATIE_KLEUR } from '../components/keuze.js';
import { currentMonth } from '../components/periode.js';
import { esc, attr } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'bb', 'hbvp'];
const KLEUR = { facebook: ['#24558D', '#C5D3EA'], instagram: ['#D8659F', '#F3C4D9'] };
const r1 = (x) => +x.toFixed(1);
const soortRij = (soorten, soort, label) => `<div class="jrow" role="group" aria-label="${label}">${soorten.map(([id, l]) =>
  `<button type="button" class="jchip${soort === id ? ' on' : ''}" aria-pressed="${soort === id}" data-set="${attr({ soort: id === 'alles' ? null : id })}">${esc(l)}</button>`).join('')}</div>`;
const legenda = (extra) => `<div class="tl-legenda"><span><i style="background:${KLEUR.facebook[0]}"></i>Facebook</span><span><i style="background:${KLEUR.instagram[0]}"></i>Instagram</span>${extra}</div>`;
// items: [{ jaar, datum, titel, tekst, voet, url, kleur }], op volgorde
function perJaar(items) {
  const groepen = [];
  for (const e of items) { const g = groepen.at(-1); if (g?.jaar === e.jaar) g.items.push(e); else groepen.push({ jaar: e.jaar, items: [e] }); }
  return `<div>${groepen.map((g) => `<div class="tl-jaar"><h3>${g.jaar}</h3><div class="tl-lijst">${g.items.map((e) => `<div class="tl-item"><i style="background:${e.kleur}"></i>
    <span class="muted">${esc(e.datum)}</span><div><b>${esc(e.titel)}</b>${e.tekst ? `<p>${esc(e.tekst)}</p>` : ''}<span class="tiny muted">${esc(e.voet)}${e.url ? ` · <a href="${esc(e.url)}" target="_blank" rel="noopener">Bron openen</a>` : ''}</span></div></div>`).join('')}</div></div>`).join('')}</div>`;
}

const SOORTEN = [['alles', 'Alles'], ['account', 'Accounts'], ['first', 'Eerste posts'], ['growth', 'Groei en topposts'], ['name', 'Naam en logo'], ['place', 'De locaties']];
const tijd = (d) => { const [y, m, dag] = d.split('-').map(Number); return y + (m - 1 + (dag - 1) / 31) / 12; };

export function renderTijdlijn({ data, location, query, now = currentMonth() }) {
  const allowed = ORDER.filter((id) => data.allowed.includes(id));
  const locs = location === 'alle' ? allowed : [location];
  const soort = SOORTEN.some(([id]) => id === query.get('soort')) ? query.get('soort') : 'alles';
  const jaren = Number(now.slice(0, 4)) - 2010 + 1;
  const X = (t) => r1(300 + ((t - 2010) / jaren) * 810);
  const la = ACCOUNTS.filter((l) => locs.includes(l.loc)), top = 52, vh = top + la.length * 36 + 6, bodem = vh - 4, eind = X(2010 + jaren - 0.01);
  const merk = [['2015-06-23', 'Brand', 'hg'], ['2016-03-25', 'Nieuw restaurant', 'hg'], ['2023-12-04', 'De SternHof verkocht', 'bb']].filter((m) => locs.includes(m[2])).map(([d, t]) => {
    const x = X(tijd(d)), rechts = t === 'Nieuw restaurant';
    return `<line x1="${x}" x2="${x}" y1="24" y2="${bodem}" stroke="#B5651D" stroke-dasharray="3 4"></line><text x="${rechts ? x + 6 : x - 6}" y="40" text-anchor="${rechts ? 'start' : 'end'}" font-size="12" font-weight="700" fill="#4A3D5C">${t}</text>`;
  }).join('');
  const banen = la.map((l, i) => {
    const y = top + i * 36, x = X(tijd(l.begin)), x1 = X(tijd(l.post)), [c, licht] = KLEUR[l.plat];
    return `<text x="0" y="${y + 12}" font-size="13" font-weight="700" fill="#2B1E3F">${esc(`${loc(l.loc).short}, ${PLATFORM_LABEL[l.plat]}`)}</text>
      <rect x="${x}" y="${y}" width="${r1(Math.max(0, x1 - x))}" height="14" rx="7" fill="${licht}"></rect><rect x="${x1}" y="${y}" width="${r1(eind - x1)}" height="14" rx="7" fill="${c}"></rect>
      <circle cx="${x1}" cy="${y + 7}" r="6" fill="#ffffff" stroke="${c}" stroke-width="3"></circle>
      <text x="${r1(x - 10)}" y="${y + 12}" text-anchor="end" font-size="12" font-weight="700" fill="#2B1E3F">${esc(l.datum)}</text><text x="1130" y="${y + 12}" font-size="13" fill="#2B1E3F">${esc(l.namen)}</text>`;
  }).join('');
  const items = GEBEURTENISSEN.filter((e) => locs.includes(e.loc) && (soort === 'alles' || e.soort.split(' ').includes(soort))).map((e) => {
    const o = soort === 'first' ? e.eerste : null;
    return { jaar: e.op.slice(0, 4), datum: e.datum, titel: o?.titel || e.titel, tekst: o?.tekst || e.tekst, voet: `${loc(e.loc).short} · ${o ? 'Post' : e.bron}`, url: o?.url || e.url, kleur: LOCATIE_KLEUR[e.loc].kleur };
  });
  return `<section class="card tl"><div><h2>Tijdlijn van alle accounts</h2><p class="muted h-sub">Wanneer elk account begon, voor het eerst postte en veranderde, en wat er toen gebeurde.</p></div>
    ${LocatieChips({ locations: allowed.map(loc), current: location })}
    ${legenda('<span><i class="rond"></i>Oudste post</span><span>Licht deel: het account bestaat, maar er zijn geen posts gevonden</span>')}
    <div class="lijnen-scroll"><svg class="tl-svg" viewBox="0 0 1240 ${vh}" role="img" aria-label="Startdatum van elk Facebook- en Instagram-account vanaf 2010">
      <text x="1130" y="16" font-size="12" font-weight="700" fill="#4A3D5C">Naam gewijzigd</text>
      ${Array.from({ length: jaren }, (_, i) => `<line x1="${X(2010 + i)}" x2="${X(2010 + i)}" y1="24" y2="${bodem}" stroke="#ECE6F3"></line><text x="${X(2010.5 + i)}" y="16" text-anchor="middle" font-size="12" fill="#6B5E7A">${2010 + i}</text>`).join('')}${merk}${banen}</svg></div>
    <p class="small muted">Facebook en Instagram tonen hoe vaak een naam is gewijzigd, maar niet wanneer en ook niet de oude namen. Wat we in oude posts terugvonden, staat onder Naam en logo.</p>
    <div class="tl-kop">${soortRij(SOORTEN, soort, 'Soort gebeurtenis')}</div>
    ${items.length ? perJaar(items) : '<p class="empty">Niets gevonden in deze selectie.</p>'}</section>`;
}

const RSOORT = [['alles', 'Alles'], ['meta', 'Veranderingen bij Meta'], ['wij', 'Bij ons']];
export function renderRegelboek({ query, now = currentMonth() }) {
  const soort = RSOORT.some(([id]) => id === query.get('soort')) ? query.get('soort') : 'alles';
  const n = Number(now.slice(0, 4)) - 2013 + 1, X = (t) => r1(250 + ((t - 2013) / n) * 824), eind = X(2013 + n), ph = 56 + BRUIKBAAR.length * 30, grens = X(2026);
  const banen = BRUIKBAAR.map((l, i) => {
    const y = 58 + i * 30, x = X(l.vanaf), x0 = l.onjuist ? X(l.onjuist) : x, [c, licht] = KLEUR[l.plat];
    return `<text x="0" y="${y + 12}" font-size="14" font-weight="700" fill="#2B1E3F">${esc(`${l.cijfer}, ${PLATFORM_LABEL[l.plat]}`)}</text>${x > x0 ? `<rect x="${x0}" y="${y}" width="${r1(x - x0 + 8)}" height="14" rx="7" fill="${licht}"></rect>` : ''}${l.hand ? `<rect x="${X(l.hand)}" y="${y + 1}" width="${r1(x - X(l.hand) + 8)}" height="12" rx="6" fill="#ffffff" stroke="${c}" stroke-width="2" stroke-dasharray="4 3"></rect>` : ''}
      <rect x="${x}" y="${y}" width="${r1(eind - x)}" height="14" rx="7" fill="${c}"></rect><text x="1106" y="${y + 12}" font-size="14" fill="#2B1E3F">${esc(l.tekst)}</text>`;
  }).join('');
  return `<section class="card tl"><div><h2>Regelboek: welke cijfers gebruiken we, en vanaf wanneer?</h2><p class="muted h-sub">Begindata van Hans &amp; Grietje. Bij de andere locaties kunnen ze later liggen.</p></div>
    <p class="rb-grens"><b>Waarom 1 januari 2026 de grens is:</b> 2026 is het eerste hele jaar met alle cijfers in Meta’s nieuwe telling. Alles tot en met 2025 halen we één keer op en zetten we vast, ook omdat Meta paginacijfers maar twee jaar bewaart. Vanaf 2026 houden we de cijfers bij.</p>
    ${legenda('<span>Volle balk: dit cijfer gebruiken we</span><span>Stippelrand: met de hand bijgehouden door marketing, want Meta geeft het niet meer</span><span>Lichte balk: Meta geeft soms een getal, maar dat klopt niet</span>')}
    <div class="lijnen-scroll"><svg class="tl-svg" viewBox="0 0 1240 ${ph + 4}" role="img" aria-label="Per cijfer vanaf welk moment het bruikbaar is, vanaf 2013">
      <rect x="${grens}" y="0" width="${r1(eind - grens)}" height="${ph}" fill="#F1F7F4"></rect>
      <text x="${grens - 10}" y="16" text-anchor="end" font-size="13" font-weight="800" fill="#4A3D5C">Staat vast</text><text x="${grens + 6}" y="16" font-size="12" font-weight="800" fill="#2F6B5C">Loopt nog</text><text x="1106" y="16" font-size="13" font-weight="800" fill="#4A3D5C">Te gebruiken vanaf</text>
      ${Array.from({ length: n }, (_, i) => `<line x1="${X(2013 + i)}" x2="${X(2013 + i)}" y1="44" y2="${ph}" stroke="#ECE6F3"></line><text x="${X(2013.5 + i)}" y="38" text-anchor="middle" font-size="13" fill="#6B5E7A">${2013 + i}</text>`).join('')}${banen}
      <line x1="${grens}" x2="${grens}" y1="0" y2="${ph}" stroke="#2F6B5C" stroke-width="2"></line></svg></div>
    <p class="small muted"><b>Met de hand bijgehouden, per locatie:</b> bij Kabouterbos hetzelfde als bij Hans &amp; Grietje. Bij het Heksenblotevoetenpad Instagram-volgers vanaf januari 2025 en Instagram-weergaven vanaf maart 2025. Bij De Betovering allebei vanaf juni 2025, toen dat account begon.</p>
    <div class="tl-kop"><h3>Onze regels</h3><div class="rb-regels">${REGELS.map((r) => `<div><b>${esc(r.titel)}</b>${r.bouwen ? '<span class="rb-tag">nog te bouwen</span>' : ''}<p>${esc(r.tekst)}</p></div>`).join('')}</div></div>
    <div class="tl-kop frow"><h3>Wat veranderde wanneer?</h3>${soortRij(RSOORT, soort, 'Soort')}</div>
    ${perJaar(VERANDERINGEN.filter((e) => soort === 'alles' || e.soort === soort).map((e) => ({ ...e, voet: `${e.soort === 'meta' ? 'Verandering bij Meta' : 'Bij ons'} · ${e.bron}`, kleur: e.soort === 'meta' ? '#2B1E3F' : '#2F7D6B' })))}</section>`;
}
