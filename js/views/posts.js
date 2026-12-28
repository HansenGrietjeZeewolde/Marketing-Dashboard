// =====================================================================
// Scherm: Posts (ontwerp: ontwerp/portaalstijl/PDef-Posts.dc.html)
// Volgorde: filterblok (periode · locaties · platform · soort · organisch/
// advertentie) · beste en slechtste posts · alle posts (zoeken, sorteren,
// bladeren, downloaden).
// Adres: #/posts/alle?van=2026-10&tot=2026-10&loc=hg,kbb&p=instagram&soort=reel&bron=advertenties&rang=views
// =====================================================================
import { loc, monthOf, dayLabel, timeLabel, TYPE_LABEL, PLATFORM_LABEL, inSource, isAdPost, groupAds, ownCollabLinks, collabPosts, compareCollabs, rankTitle } from '../data.js';
import { ADVERTENTIES_AAN } from '../config.js';
import { parsePeriode, PeriodePicker } from '../components/periode.js';
import { LocatieMulti, Segment, LOCATIE_KLEUR } from '../components/keuze.js';
import { Tabel } from '../components/tabel.js';
import { DownloadKnop } from '../components/download.js';
import { ui } from '../components/staat.js';
import { esc, attr, nl } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'hbvp', 'bb'];   // volgorde van de chips in het ontwerp
const SOORT = [['alle', 'Alles'], ['reel', 'Reels'], ['photo', "Foto's"], ['carousel', 'Carrousels']];
const BRON = [['alle', 'Alles'], ['organisch', 'Eigen posts'], ['samenwerking', 'Samenwerkingen'], ['advertenties', 'Advertenties']];
const RANG = [['reach', 'Bereik'], ['views', 'Weergaven'], ['interactions', 'Interacties']];
const RANG_LABEL = { reach: 'bereik', views: 'weergaven', interactions: 'interacties' };
// Uitgezet (config.js): niet te kiezen, en advertenties staan ook niet in de lijst onder "Alles".
const BRON_KEUS = ADVERTENTIES_AAN ? BRON : BRON.filter(([k]) => k !== 'advertenties');
const NB = 'niet beschikbaar';
const pick = (q, key, list, def) => (list.some(([k]) => k === q.get(key)) ? q.get(key) : def);

export function readPostsState(query, location, allowed) {
  const fromUrl = (query.get('loc') || '').split(',').filter((id) => allowed.includes(id));
  const bron = pick(query, 'bron', BRON_KEUS, 'alle');
  return {
    p: parsePeriode(query),
    locs: fromUrl.length ? fromUrl : location !== 'alle' && allowed.includes(location) ? [location] : [],
    platform: pick(query, 'p', [['samen'], ['facebook'], ['instagram']], 'samen'),
    soort: pick(query, 'soort', SOORT, 'alle'),
    bron,
    // Samenwerkingen standaard op weergaven: bereik geeft Meta er niet van.
    rang: pick(query, 'rang', RANG, bron === 'samenwerking' ? 'views' : 'reach')
  };
}

const capText = (p) => String(p.caption || '').replace(/\s+/g, ' ').trim() || '(geen tekst)';
const dateText = (p) => `${dayLabel(p)} ${timeLabel(p)}`;
const adTag = (p) => (p.is_ad ? `<span class="adtag">ADVERTENTIE${p.variants > 1 ? ` · ${p.variants} VARIANTEN` : ''}</span>` : '');
const collabTag = (p) => (p.is_collab || p.own_collab ? `<span class="adtag" style="background:#E3EEF9;color:#1D4468">SAMENWERKING${p.is_collab && p.username ? ` · @${esc(p.username)}` : ''}</span>` : '');
const tags = (p) => adTag(p) + collabTag(p);
const capLink = (p, cls = '') => p.permalink
  ? `<a class="${cls}" href="${esc(p.permalink)}" target="_blank" rel="noopener" title="${esc(capText(p))}">${esc(capText(p))}</a>`
  : `<span class="${cls}" title="${esc(capText(p))}">${esc(capText(p))}</span>`;
const locDot = (id) => `<span class="locname"><span class="dot" style="background:${LOCATIE_KLEUR[id]?.kleur}" aria-hidden="true"></span>${esc(loc(id).short)}</span>`;

export function renderPosts({ data, location, query }) {
  const allowedIds = ORDER.filter((id) => data.allowed.includes(id));
  const allowed = allowedIds.map(loc);
  const s = readPostsState(query, location, allowedIds);
  const locSet = s.locs.length ? s.locs : allowedIds;
  const months = new Set(s.p.months);

  // Selectie: geldt voor de top 3 en de lijst.
  // Varianten van dezelfde advertentie staan er als één regel.
  const picked = data.posts.filter((p) => months.has(monthOf(p)) && locSet.includes(p.location_id) &&
    (s.platform === 'samen' || p.platform === s.platform) &&
    (s.soort === 'alle' || p.media_type === s.soort));
  // Samenwerkingen: posts van een ander account (apart geteld), en eigen posts die met een
  // ander eigen account zijn gedeeld (die tellen gewoon als eigen post, met een label).
  const ownLinks = ownCollabLinks(data.collabs);
  const marked = picked.map((p) => (ownLinks.has(p.permalink) && !isAdPost(p) ? { ...p, own_collab: true } : p));
  const outside = s.platform === 'facebook' ? [] : collabPosts(data.collabs, { locations: locSet, months: s.p.months })
    .filter((p) => s.soort === 'alle' || p.media_type === s.soort);
  const onlyCollab = s.bron === 'samenwerking';
  const posts = marked.filter((p) => !isAdPost(p) && (onlyCollab ? p.own_collab : inSource(p, s.bron)));
  const ads = onlyCollab || !ADVERTENTIES_AAN ? [] : groupAds(marked.filter((p) => isAdPost(p) && inSource(p, s.bron)));
  const collabs = s.bron === 'alle' || onlyCollab ? outside : [];
  const base = [...posts, ...ads, ...collabs].sort((a, b) => b.published_local.localeCompare(a.published_local));
  const allOn = locSet.length === allowedIds.length;
  const locTxt = allOn ? (allowedIds.length > 1 ? 'Alle locaties' : loc(allowedIds[0]).short) : locSet.map((id) => loc(id).short).join(', ');
  const platTxt = s.platform === 'samen' ? 'Facebook en Instagram' : PLATFORM_LABEL[s.platform];
  const count = (n, one, many) => `${nl(n)} ${n === 1 ? one : many}`;
  // Eén telling voor de hele pagina: posts van een ander account plus eigen posts die met een
  // ander eigen account zijn gedeeld. Die laatste tellen ook als eigen post.
  const ownShared = marked.filter((p) => p.own_collab && !isAdPost(p));
  const collabAll = [...ownShared, ...outside];
  const nCollab = collabAll.length;
  const ownText = ownShared.length ? `${nl(ownShared.length)} daarvan ${ownShared.length === 1 ? 'is een eigen post die' : 'zijn eigen posts die'} met een ander eigen account ${ownShared.length === 1 ? 'is' : 'zijn'} gedeeld` : '';
  const collabText = count(nCollab, 'samenwerking', 'samenwerkingen');
  const parts = onlyCollab ? [collabText]
    : [posts.length || s.bron !== 'advertenties' ? count(posts.length, 'post', 'posts') : '', s.bron === 'alle' && nCollab ? collabText : '',
      ads.length ? count(ads.length, 'advertentie', 'advertenties') : ''].filter(Boolean);
  const subtitle = `${locTxt} · ${platTxt} · ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} en ${parts.at(-1)}` : parts[0] || '0 advertenties'}${ownText && s.bron !== 'organisch' && s.bron !== 'advertenties' ? ` (${ownText})` : ''}`;

  // ---------- beste en slechtste ----------
  const val = (p) => Number(p[s.rang]) || 0;
  // Posts van een ander account doen alleen mee als je op samenwerkingen filtert.
  const ranked = base.filter((p) => (onlyCollab || !p.is_collab) && p[s.rang] !== null && p[s.rang] !== undefined).sort((a, b) => val(b) - val(a));
  const n3 = Math.min(3, ranked.length);
  // Rangnummer in een neutraal blokje, in de kleur van de locatie van de post.
  const item = (p, i) => `<div class="top-item">
      <span class="rk-n" style="color:${LOCATIE_KLEUR[p.location_id]?.opLicht || 'var(--ink)'}" title="${esc(loc(p.location_id).short)}">${i + 1}</span>
      <div class="thumbbox" aria-hidden="true">${esc(TYPE_LABEL[p.media_type] || '')}${p.thumbnail_url ? `<img src="${esc(p.thumbnail_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</div>
      <div style="min-width:0;display:flex;flex-direction:column;gap:3px">
        <span class="meta">${tags(p)}${esc(loc(p.location_id).short)} · ${PLATFORM_LABEL[p.platform]} · ${esc(dateText(p))}</span>
        ${capLink(p, 'cap')}
        <span class="nums">${RANG.map(([k]) => (p.is_collab && p[k] === null ? `${RANG_LABEL[k]} ${NB}` : `${k === s.rang ? `<b>${nl(p[k])}</b>` : nl(p[k])} ${RANG_LABEL[k]}`)).join(' · ')}</span>
      </div></div>`;
  // Buiten de lijst: posts van een ander account, tenzij je daarop filtert.
  const leftOut = !onlyCollab && s.platform !== 'facebook' && s.bron !== 'advertenties'
    ? `<p class="small muted" style="margin:0">Samenwerkingen van andere accounts staan niet in deze lijsten.</p>` : '';
  const list = (title, items) => `<div class="card toplist">
      <h2>${esc(title)}</h2>
      ${items.length ? items.map((p, i) => item(p, i)).join('') : `<p class="small muted">${base.length && !ranked.length ? `Van deze posts is geen ${RANG_LABEL[s.rang]} bekend. Rangschik op iets anders.` : 'Geen posts met deze filters.'}</p>`}</div>`;
  const lists = list(`${rankTitle(s.rang, n3)} · ${s.p.label}`, ranked.slice(0, n3)) +
    list(`${rankTitle(s.rang, ranked.length > 3 ? 3 : 0, true)} · ${s.p.label}`, ranked.length > 3 ? ranked.slice(-3).reverse() : []);

  // ---------- alle posts ----------
  const q = (ui.zoek.posts || '').toLowerCase().trim();
  const rows = base.filter((p) => !q || [dateText(p), loc(p.location_id).name, loc(p.location_id).short, PLATFORM_LABEL[p.platform],
    TYPE_LABEL[p.media_type], capText(p), p.is_ad ? 'advertentie' : 'organisch', p.is_collab || p.own_collab ? `samenwerking ${p.username || ''}` : ''].join(' ').toLowerCase().includes(q));
  const numCol = (key, label, cls = '') => ({ key, label, num: true, cls, render: (p) => (p.is_collab && (p[key] === null || p[key] === undefined) ? `<span class="small muted">${NB}</span>` : nl(p[key])), sortValue: (p) => (p[key] === null || p[key] === undefined ? null : Number(p[key])) });
  const columns = [
    { key: 'published_local', label: 'Datum', sort: false, cls: 'nowrap', render: (p) => esc(dateText(p)) },
    { key: 'location_id', label: 'Locatie', sort: false, cls: 'nowrap', render: (p) => (p.locations || [p.location_id]).map(locDot).join('<br>') },
    { key: 'platform', label: 'Platform', sort: false, render: (p) => PLATFORM_LABEL[p.platform] },
    { key: 'media_type', label: 'Soort', sort: false, cls: 'nowrap', render: (p) => esc(TYPE_LABEL[p.media_type] || '') },
    { key: 'caption', label: 'Post', sort: false, render: (p) => `<div class="capcell">${tags(p)}${capLink(p)}</div>` },
    numCol('views', 'Weergaven'), numCol('reach', 'Bereik', 'b'), numCol('likes', 'Likes'),
    numCol('comments', 'Reacties'), numCol('shares', 'Gedeeld'), numCol('saves', 'Opgeslagen')
  ];
  // Eigen sortering voor samenwerkingen: standaard op weergaven, onbekend onderaan.
  const table = Tabel({ id: onlyCollab ? 'posts-samen' : 'posts', columns, rows, pageSize: 12, defaultSort: { key: onlyCollab ? 'views' : 'reach', dir: 'desc' },
    empty: 'Geen posts met deze filters.', caption: 'Alle posts', noun: onlyCollab ? 'samenwerkingen' : collabs.length ? 'posts en samenwerkingen' : 'posts', minWidth: 1100 });

  const make = () => ({
    filename: `posts ${s.p.label}.xlsx`,
    melding: `Gedownload: ${nl(rows.length)} posts (Excel).`,
    sheets: [{ name: 'Posts', rows: rows.map((p) => ({
      Datum: p.published_local.slice(0, 16).replace('T', ' '), Locatie: (p.locations || [p.location_id]).map((id) => loc(id).name).join(', '), Platform: PLATFORM_LABEL[p.platform],
      Soort: TYPE_LABEL[p.media_type] || '', 'Organisch of advertentie': p.is_ad ? 'Advertentie' : 'Organisch', Samenwerking: p.is_collab ? `@${p.username || 'onbekend'}` : p.own_collab ? 'Eigen accounts' : '', Varianten: p.variants || null, Post: capText(p),
      ...Object.fromEntries([['Weergaven', 'views'], ['Bereik', 'reach'], ['Likes', 'likes'], ['Reacties', 'comments'], ['Gedeeld', 'shares'], ['Opgeslagen', 'saves'], ['Interacties', 'interactions']]
        .map(([l, k]) => [l, p[k] ?? (p.is_collab ? NB : null)])), Link: p.permalink || ''
    })) }]
  });

  // ---------- samenwerkingen naast eigen posts ----------
  // Eigen Instagram-posts die ook als advertentie liepen blijven buiten het gemiddelde.
  const ownIg = marked.filter((p) => p.platform === 'instagram' && !isAdPost(p) && !p.is_ad && !p.own_collab);
  const cmp = collabAll.length && s.bron !== 'advertenties' ? compareCollabs(collabAll, ownIg) : null;
  const cell = (x, unit) => (x.value === null ? `<span class="small muted">${NB}</span>` : `${nl(x.value)} <span class="small muted">(${count(x.n, unit[0], unit[1])})</span>`);
  const P = ['post', 'posts'], RL = ['reel', 'reels'];
  const compare = cmp ? `
  <section class="card" aria-labelledby="samenwerkingen"><div class="card-head"><h2 id="samenwerkingen" style="font-size:18px">Samenwerkingen naast eigen posts</h2>
      ${onlyCollab ? '' : `<button type="button" class="linkreset" data-set="${attr({ bron: 'samenwerking', rang: null })}" data-reset="posts-samen" data-naar="alle-posts">Bekijk ${nCollab === 1 ? 'deze samenwerking' : `deze ${nl(nCollab)} samenwerkingen`} →</button>`}</div>
    <div class="tabel-wrap"><table class="tabel" style="min-width:520px">
      <thead><tr><th class="first"><span class="th-plain">Gemiddeld op Instagram · ${esc(s.p.label)}</span></th><th class="r"><span class="th-plain">Samenwerkingen</span></th><th class="r"><span class="th-plain">Eigen posts</span></th></tr></thead>
      <tbody>
        <tr><td class="first">Interacties per post</td><td class="r">${cell(cmp.interactions.collab, P)}</td><td class="r">${cell(cmp.interactions.own, P)}</td></tr>
        <tr><td class="first">Weergaven per reel</td><td class="r">${cell(cmp.views.collab, RL)}</td><td class="r">${cell(cmp.views.own, RL)}</td></tr>
        <tr><td class="first">Bereik per post</td><td class="r">${cell(cmp.reach.collab, P)}</td><td class="r">${cell(cmp.reach.own, P)}</td></tr>
      </tbody></table></div>
    <p class="small muted">Het gaat om ${collabText}${ownText ? `; ${ownText}` : ''}. Een samenwerking bereikt ook de volgers van het andere account, dus een hoger cijfer komt niet alleen door ons. Meta geeft geen bereik van posts van een ander account, en weergaven alleen bij reels. Eigen posts die ook als advertentie liepen tellen hier niet mee.</p>
  </section>` : '';

  const canReset = !allOn || s.platform !== 'samen' || s.soort !== 'alle' || s.bron !== 'alle' || s.p.preset !== 'vorige';
  const reset = { loc: null, p: null, soort: null, bron: null, van: null, tot: null, '@plaats': 'alle' };
  const R = 'posts,posts-samen';
  const bronKnoppen = BRON.map(([k, l]) => (k === 'advertenties' && !ADVERTENTIES_AAN ? [k, l, 'binnenkort'] : [k, k === 'samenwerking' ? `${l} (${nl(nCollab)})` : l]));

  return `
  <div class="page-head"><h1>Posts</h1><p class="sub">${esc(subtitle)}</p></div>

  <section aria-label="Filters" class="filterblock">
    ${PeriodePicker(s.p)}
    <div class="fgroup"><span class="flabel">Locatie</span>${LocatieMulti({ locations: allowed, selected: s.locs, reset: R })}</div>
    <div class="fgroup herkomst"><span class="flabel">Toon</span>${Segment({ label: 'Eigen posts, samenwerkingen of advertenties', key: 'bron', options: bronKnoppen, current: s.bron, reset: R })}</div>
    <div class="fline">
      <div class="fgroup"><span class="flabel">Platform</span>${Segment({ label: 'Platform', key: 'p', options: [['samen', 'Beide'], ['facebook', 'Facebook'], ['instagram', 'Instagram']], current: s.platform, reset: R })}</div>
      <div class="fgroup"><span class="flabel">Soort post</span>${Segment({ label: 'Soort post', key: 'soort', options: SOORT, current: s.soort, reset: R })}</div>
      <div class="tail"><span class="small muted">Geldt voor de top 3 en de lijst</span>
        ${canReset ? `<button type="button" class="linkreset" data-set="${attr(reset)}" data-sluit="1" data-reset="${R}">Filters wissen</button>` : ''}</div>
    </div>
  </section>

  <div class="sect-head"><h2>Beste en slechtste posts</h2>
    <div class="rk"><span class="small muted">Rangschikken op</span>${Segment({ label: 'Rangschikken op', key: 'rang', options: RANG, current: s.rang })}</div></div>
  ${leftOut}
  <section class="grid2 start" aria-label="Beste en slechtste posts op ${esc(RANG_LABEL[s.rang])}">${lists}</section>

  ${compare}

  <section class="card flush" aria-labelledby="alle-posts">
    <div class="card-top" style="border-bottom:1px solid var(--line)">
      <div class="frow"><h2 id="alle-posts" style="font-size:18px;margin-right:auto">${onlyCollab ? 'Alle samenwerkingen' : 'Alle posts'}</h2>
        <div class="searchbox"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B5E7A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>
          <input type="search" data-zoek="posts" data-reset="${R}" value="${esc(ui.zoek.posts || '')}" aria-label="Zoeken in alle posts" placeholder="Zoek op tekst, locatie, platform, soort of datum"></div>
        ${DownloadKnop({ id: 'posts', label: 'Download selectie', make })}
      </div>
    </div>
    ${table}
  </section>
  <p class="small muted">Cijfers tot nu toe. Een post wordt tot 35 dagen oud elke dag bijgewerkt, tot 90 dagen elke zondag, daarna niet meer. Betaalde weergaven tellen mee.${data.collabs ? '' : ' Instagram-samenwerkingen van andere accounts staan hier nog niet bij.'} Facebook levert geen “opgeslagen”; daar staat een streepje, en de interacties zijn daardoor lager dan in Meta.${ADVERTENTIES_AAN ? ' Varianten van dezelfde advertentie staan op één regel; hun bereik kun je niet optellen, dus daar staat ook een streepje.' : ''}</p>`;
}
