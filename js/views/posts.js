// =====================================================================
// Scherm: Posts (ontwerp: ontwerp/portaalstijl/PDef-Posts.dc.html)
// Volgorde: filterblok (periode · locaties · platform · soort · organisch/
// advertentie) · beste en slechtste posts · alle posts (zoeken, sorteren,
// bladeren, downloaden).
// Adres: #/posts/alle?van=2026-10&tot=2026-10&loc=hg,kbb&p=instagram&soort=reel&bron=advertenties&rang=views
// =====================================================================
import { loc, monthOf, dayLabel, timeLabel, TYPE_LABEL, PLATFORM_LABEL, inSource, isAdPost, groupAds } from '../data.js';
import { parsePeriode, PeriodePicker } from '../components/periode.js';
import { LocatieMulti, Segment, LOCATIE_KLEUR } from '../components/keuze.js';
import { Tabel } from '../components/tabel.js';
import { DownloadKnop } from '../components/download.js';
import { ui } from '../components/staat.js';
import { esc, attr, nl } from '../components/opmaak.js';

const ORDER = ['hg', 'kbb', 'hbvp', 'bb'];   // volgorde van de chips in het ontwerp
const SOORT = [['alle', 'Alles'], ['reel', 'Reels'], ['photo', "Foto's"], ['carousel', 'Carrousels']];
const BRON = [['alle', 'Beide'], ['organisch', 'Organisch'], ['advertenties', 'Advertenties']];
const RANG = [['reach', 'Bereik'], ['views', 'Weergaven'], ['interactions', 'Interacties']];
const RANG_LABEL = { reach: 'bereik', views: 'weergaven', interactions: 'interacties' };
const pick = (q, key, list, def) => (list.some(([k]) => k === q.get(key)) ? q.get(key) : def);

export function readPostsState(query, location, allowed) {
  const fromUrl = (query.get('loc') || '').split(',').filter((id) => allowed.includes(id));
  return {
    p: parsePeriode(query),
    locs: fromUrl.length ? fromUrl : location !== 'alle' && allowed.includes(location) ? [location] : [],
    platform: pick(query, 'p', [['samen'], ['facebook'], ['instagram']], 'samen'),
    soort: pick(query, 'soort', SOORT, 'alle'),
    bron: pick(query, 'bron', BRON, 'alle'),
    rang: pick(query, 'rang', RANG, 'reach')
  };
}

const capText = (p) => String(p.caption || '').replace(/\s+/g, ' ').trim() || '(geen tekst)';
const dateText = (p) => `${dayLabel(p)} ${timeLabel(p)}`;
const adTag = (p) => (p.is_ad ? `<span class="adtag">ADVERTENTIE${p.variants > 1 ? ` · ${p.variants} VARIANTEN` : ''}</span>` : '');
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
    (s.soort === 'alle' || p.media_type === s.soort) && inSource(p, s.bron));
  const posts = picked.filter((p) => !isAdPost(p)), ads = groupAds(picked.filter(isAdPost));
  const base = [...posts, ...ads].sort((a, b) => b.published_local.localeCompare(a.published_local));
  const allOn = locSet.length === allowedIds.length;
  const locTxt = allOn ? (allowedIds.length > 1 ? 'Alle locaties' : loc(allowedIds[0]).short) : locSet.map((id) => loc(id).short).join(', ');
  const platTxt = s.platform === 'samen' ? 'Facebook en Instagram' : PLATFORM_LABEL[s.platform];
  const subtitle = `${locTxt} · ${platTxt} · ${nl(posts.length)} posts${ads.length ? ` en ${nl(ads.length)} ${ads.length === 1 ? 'advertentie' : 'advertenties'}` : ''}`;

  // ---------- beste en slechtste ----------
  const val = (p) => Number(p[s.rang]) || 0;
  const ranked = base.filter((p) => p[s.rang] !== null && p[s.rang] !== undefined).sort((a, b) => val(b) - val(a));
  const n3 = Math.min(3, ranked.length);
  // Rangnummer in een neutraal blokje, in de kleur van de locatie van de post.
  const item = (p, i) => `<div class="top-item">
      <span class="rk-n" style="color:${LOCATIE_KLEUR[p.location_id]?.opLicht || 'var(--ink)'}" title="${esc(loc(p.location_id).short)}">${i + 1}</span>
      <div class="thumbbox" aria-hidden="true">${esc(TYPE_LABEL[p.media_type] || '')}${p.thumbnail_url ? `<img src="${esc(p.thumbnail_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</div>
      <div style="min-width:0;display:flex;flex-direction:column;gap:3px">
        <span class="meta">${adTag(p)}${esc(loc(p.location_id).short)} · ${PLATFORM_LABEL[p.platform]} · ${esc(dateText(p))}</span>
        ${capLink(p, 'cap')}
        <span class="nums"><b>${nl(p.reach)}</b> bereik · ${nl(p.views)} weergaven · ${nl(p.interactions)} interacties</span>
      </div></div>`;
  const list = (title, items) => `<div class="card toplist">
      <h2>${esc(title)}</h2>
      ${items.length ? items.map((p, i) => item(p, i)).join('') : '<p class="small muted">Geen posts met deze filters.</p>'}</div>`;
  const lists = list(`Beste ${n3} posts · ${s.p.label}`, ranked.slice(0, n3)) +
    list(`Slechtste ${n3} posts · ${s.p.label}`, ranked.length > 3 ? ranked.slice(-3).reverse() : []);

  // ---------- alle posts ----------
  const q = (ui.zoek.posts || '').toLowerCase().trim();
  const rows = base.filter((p) => !q || [dateText(p), loc(p.location_id).name, loc(p.location_id).short, PLATFORM_LABEL[p.platform],
    TYPE_LABEL[p.media_type], capText(p), p.is_ad ? 'advertentie' : 'organisch'].join(' ').toLowerCase().includes(q));
  const numCol = (key, label, cls = '') => ({ key, label, num: true, cls, render: (p) => nl(p[key]), sortValue: (p) => (p[key] === null || p[key] === undefined ? null : Number(p[key])) });
  const columns = [
    { key: 'published_local', label: 'Datum', sort: false, cls: 'nowrap', render: (p) => esc(dateText(p)) },
    { key: 'location_id', label: 'Locatie', sort: false, cls: 'nowrap', render: (p) => locDot(p.location_id) },
    { key: 'platform', label: 'Platform', sort: false, render: (p) => PLATFORM_LABEL[p.platform] },
    { key: 'media_type', label: 'Soort', sort: false, cls: 'nowrap', render: (p) => esc(TYPE_LABEL[p.media_type] || '') },
    { key: 'caption', label: 'Post', sort: false, render: (p) => `<div class="capcell">${adTag(p)}${capLink(p)}</div>` },
    numCol('views', 'Weergaven'), numCol('reach', 'Bereik', 'b'), numCol('likes', 'Likes'),
    numCol('comments', 'Reacties'), numCol('shares', 'Gedeeld'), numCol('saves', 'Opgeslagen')
  ];
  const table = Tabel({ id: 'posts', columns, rows, pageSize: 12, defaultSort: { key: 'reach', dir: 'desc' },
    empty: 'Geen posts met deze filters.', caption: 'Alle posts', noun: 'posts', minWidth: 1100 });

  const make = () => ({
    filename: `posts ${s.p.label}.xlsx`,
    melding: `Gedownload: ${nl(rows.length)} posts (Excel).`,
    sheets: [{ name: 'Posts', rows: rows.map((p) => ({
      Datum: p.published_local.slice(0, 16).replace('T', ' '), Locatie: loc(p.location_id).name, Platform: PLATFORM_LABEL[p.platform],
      Soort: TYPE_LABEL[p.media_type] || '', 'Organisch of advertentie': p.is_ad ? 'Advertentie' : 'Organisch', Varianten: p.variants || null, Post: capText(p),
      Weergaven: p.views, Bereik: p.reach, Likes: p.likes, Reacties: p.comments, Gedeeld: p.shares, Opgeslagen: p.saves,
      Interacties: p.interactions, Link: p.permalink || ''
    })) }]
  });

  const canReset = !allOn || s.platform !== 'samen' || s.soort !== 'alle' || s.bron !== 'alle' || s.p.preset !== 'vorige';
  const reset = { loc: null, p: null, soort: null, bron: null, van: null, tot: null, '@plaats': 'alle' };
  const R = 'posts';

  return `
  <div class="page-head"><h1>Posts</h1><p class="sub">${esc(subtitle)}</p></div>

  <section aria-label="Filters" class="filterblock">
    ${PeriodePicker(s.p)}
    <div class="fgroup"><span class="flabel">Locatie</span>${LocatieMulti({ locations: allowed, selected: s.locs, reset: R })}</div>
    <div class="fline">
      <div class="fgroup"><span class="flabel">Platform</span>${Segment({ label: 'Platform', key: 'p', options: [['samen', 'Beide'], ['facebook', 'Facebook'], ['instagram', 'Instagram']], current: s.platform, reset: R })}</div>
      <div class="fgroup"><span class="flabel">Soort post</span>${Segment({ label: 'Soort post', key: 'soort', options: SOORT, current: s.soort, reset: R })}</div>
      <div class="fgroup"><span class="flabel">Organisch of advertentie</span>${Segment({ label: 'Organisch of advertentie', key: 'bron', options: BRON, current: s.bron, reset: R })}</div>
      <div class="tail"><span class="small muted">Geldt voor de top 3 en de lijst</span>
        ${canReset ? `<button type="button" class="linkreset" data-set="${attr(reset)}" data-sluit="1" data-reset="${R}">Filters wissen</button>` : ''}</div>
    </div>
  </section>

  <div class="sect-head"><h2>Beste en slechtste posts</h2>
    <div class="rk"><span class="small muted">Rangschikken op</span>${Segment({ label: 'Rangschikken op', key: 'rang', options: RANG, current: s.rang })}</div></div>
  <section class="grid2 start" aria-label="Beste en slechtste posts op ${esc(RANG_LABEL[s.rang])}">${lists}</section>

  <section class="card flush" aria-labelledby="alle-posts">
    <div class="card-top" style="border-bottom:1px solid var(--line)">
      <div class="frow"><h2 id="alle-posts" style="font-size:18px;margin-right:auto">Alle posts</h2>
        <div class="searchbox"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B5E7A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>
          <input type="search" data-zoek="posts" data-reset="${R}" value="${esc(ui.zoek.posts || '')}" aria-label="Zoeken in alle posts" placeholder="Zoek op tekst, locatie, platform, soort of datum"></div>
        ${DownloadKnop({ id: 'posts', label: 'Download selectie', make })}
      </div>
    </div>
    ${table}
  </section>
  <p class="small muted">Cijfers tot nu toe; ze lopen elke nacht bij. Facebook levert geen “opgeslagen”; daar staat een streepje. Varianten van dezelfde advertentie staan op één regel; hun bereik kun je niet optellen, dus daar staat ook een streepje.</p>`;
}
