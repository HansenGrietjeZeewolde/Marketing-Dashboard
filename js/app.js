// =====================================================================
// Hoofdprogramma: inloggen, gegevens laden, schermen tonen, knoppen.
// Adressen:  #/data/alle?j=2026&m=7   #/posts/hg   #/tijdlijn   #/regelboek   #/advertenties   #/beheer   #/mini
// Oude adressen (#/overzicht, #/analyse) blijven werken.
// =====================================================================
import { auth, db, invoke } from './api.js';
import { header, VIEWS, isBeheer, magScherm, esc } from './ui.js';
import { teamUi } from './components/team.js';
import { mergeMonthTotals, mergeFbActivity, dayIndex, applyRunningMonth } from './data.js';
import { vasteVolgers } from './historie.js';
import { zonderFoutBereik } from './begindata.js';
import { ADVERTENTIES_AAN } from './config.js';
import { currentMonth, addMonths } from './components/periode.js';
import { renderLogin } from './views/login.js';
import { renderData } from './views/data.js';
import { renderPosts } from './views/posts.js';
import { renderTijdlijn, renderRegelboek } from './views/tijdlijn.js';
import { renderAdvertenties } from './views/advertenties.js';
import { renderBeheer, beheerUi } from './views/beheer.js';
import { renderMini } from './views/mini.js';
import { bindComponents } from './components/staat.js';
import { bindLijnen } from './components/lijnen.js';

const app = document.getElementById('app');
let profile = null;
let data = null;

// ---------------- gegevens ----------------
// Posts per jaar: een jaar begint in Nederland om 23:00 UTC op 31 december.
const jaarStart = (y) => `${y - 1}-12-31T23:00:00Z`;
const recentePosts = (y) => db.select('post_stats', {
  select: 'id,location_id,platform,published_local,media_type,caption,permalink,thumbnail_url,views,reach,likes,comments,shares,saves,follows,interactions,watch_time_avg_sec,views_d7,reach_d7,interactions_d7,source,is_ad,views_paid,interactions_paid',
  and: `(published_at.gte.${jaarStart(y)},published_at.lt.${jaarStart(y + 1)})`, order: 'published_at.desc,id.desc'
});
// Posts van vóór 2025 staan vast en hebben één meting. Ze komen rechtstreeks uit de tabel posts,
// in blokken tegelijk: dat is sneller dan via post_stats.
const LOKAAL = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam', dateStyle: 'short', timeStyle: 'medium' });
async function oudePosts() {
  const grens = [2010, 2016, 2019, 2021, 2023, 2025];
  const blokken = await Promise.all(grens.slice(1).map((tot, i) => db.select('posts', {
    select: 'id,location_id,platform,published_at,media_type,caption,permalink,thumbnail_url,source,is_ad,post_metrics(captured_on,views,likes,comments,shares,saves,total_interactions)',
    and: `(published_at.gte.${jaarStart(grens[i])},published_at.lt.${jaarStart(tot)})`, order: 'published_at.desc,id.desc'
  })));
  return blokken.reverse().flat().map(({ post_metrics: m, published_at: at, ...p }) => {
    const c = [...m].sort((a, b) => b.captured_on.localeCompare(a.captured_on))[0] || {};
    return { ...p, published_local: LOKAAL.format(new Date(at)).replace(' ', 'T'), views: c.views ?? null, reach: null, likes: c.likes ?? null, comments: c.comments ?? null,
      shares: c.shares ?? null, saves: c.saves ?? null, interactions: c.total_interactions ?? null };
  });
}
// Weergaven per dag: alleen van de lopende maand en de twee maanden waarmee we die vergelijken.
const dagWeergaven = (m) => db.select('account_daily', {
  select: 'location_id,platform,day,views', views: 'not.is.null', and: `(day.gte.${m}-01,day.lt.${addMonths(m, 1)}-01)`, order: 'day,account_id'
});

async function loadData() {
  const isAdmin = isBeheer(profile);
  const now = currentMonth(), jaar = Number(now.slice(0, 4));
  const [posts, accountMonthly, summaries, members, accounts, adAccounts, adCampaigns, adDaily, adAds, adPaid, monthTotals, manual, collabs, fbActivity, daily] = await Promise.all([
    Promise.all([...Array.from({ length: jaar - 2025 + 1 }, (_, i) => recentePosts(jaar - i)), oudePosts()]).then((x) => x.flat()),
    db.select('account_monthly', { select: '*' }),
    db.select('ai_summaries', { select: 'month,location_key,screen,bullets,created_at' }),
    db.select('location_members', { select: 'user_id,location_id' }),
    db.select('social_accounts', { select: 'id,location_id,platform,handle,connected,last_synced_at' }),
    db.select('ad_accounts', { select: 'id,name,currency,location_id,has_pixel,has_campaigns,connected,last_synced_at,synced_until' }),
    ADVERTENTIES_AAN ? db.select('ad_campaigns', { select: 'id,account_id,name,objective,status,location_id,location_source,started_at,ended_at' }) : [],
    ADVERTENTIES_AAN ? db.select('ad_campaign_daily', { select: 'campaign_id,account_id,day,spend,impressions,link_clicks,conversions,conversion_value,purchases', limit: '100000' }) : [],
    ADVERTENTIES_AAN ? db.select('ad_ads', { select: 'id,campaign_id,name', limit: '20000' }) : [],
    ADVERTENTIES_AAN ? db.select('ad_paid_monthly', { select: 'location_id,platform,month,views,interactions' }).catch(() => null) : null,
    // Bestaat de tabel nog niet, dan staat er bij bereik "–".
    db.select('account_month_totals', { select: '*' }).catch(() => null),
    // Met de hand bijgehouden maandcijfers, voor maanden die Meta niet meer geeft.
    db.select('account_month_manual', { select: 'location_id,platform,month,followers,views,reach' }).catch(() => []),
    db.select('collab_posts', { select: 'location_id,external_id,username,own,published_local,media_type,caption,permalink,thumbnail_url,likes,comments,shares,saves,views', order: 'published_local.desc,external_id.desc' }).catch(() => null),
    db.select('fb_post_activity', { select: 'post_id,likes,comments,shares', order: 'post_id', limit: '20000' }).catch(() => null),
    Promise.all([now, addMonths(now, -1), addMonths(now, -12)].map(dagWeergaven)).then((x) => x.flat())
  ]);
  const allowed = isAdmin ? ['hg', 'kbb', 'hbvp', 'bb'] : members.filter((m) => m.user_id === profile.id).map((m) => m.location_id);
  const days = dayIndex(daily);
  data = { posts: zonderFoutBereik(mergeFbActivity(posts, fbActivity)), days,
    accountMonthly: applyRunningMonth(vasteVolgers(mergeMonthTotals(accountMonthly, monthTotals)), days, accounts, now), monthTotals, manual, summaries, members, accounts, adAccounts, adCampaigns, adDaily, adAds, adPaid, collabs, allowed,
    team: [], syncRuns: [], metaConnection: null };
  if (isAdmin) await loadBeheer();
}

async function loadBeheer() {
  const [team, rollen, syncRuns, conn] = await Promise.all([
    db.rpc('team_overview'),
    db.select('rollen', { select: 'rol,naam,schermen,vast', order: 'vast.desc,naam' }),
    db.select('sync_runs', { select: 'id,started_at,finished_at,status,triggered_by,details', order: 'started_at.desc', limit: '20' }),
    db.select('meta_connection', { select: 'meta_user_name,connected_by,connected_at,expires_at,ad_accounts' })
  ]);
  Object.assign(data, { team: team || [], rollen, syncRuns, metaConnection: conn[0] || null });
}

// Welke sleutels in Supabase staan (alleen ja/nee), één keer per bezoek aan Beheer.
async function loadStatus() {
  if (beheerUi.status !== null || beheerUi.statusBusy) return;
  beheerUi.statusBusy = true;
  try { beheerUi.status = await invoke('meta-connect', { action: 'status' }); }
  catch { beheerUi.status = { ai: false, tiktok: false }; }
  beheerUi.statusBusy = false;
  if (parseRoute().view === 'beheer') render();
}

// ---------------- routering ----------------
function parseRoute() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const [raw = 'data', place = 'alle'] = path.split('/');
  const view = { overzicht: 'data', analyse: 'posts' }[raw] || raw;
  return { view, place, query: new URLSearchParams(qs || '') };
}

const RENDER = { data: renderData, posts: renderPosts, tijdlijn: renderTijdlijn, regelboek: renderRegelboek, advertenties: renderAdvertenties, beheer: renderBeheer, mini: renderMini };

function render() {
  if (!profile) return;
  const { view: rawView, place, query } = parseRoute();
  let view = VIEWS.some((v) => v.id === rawView) ? rawView : 'data';
  if (!magScherm(profile, VIEWS.find((v) => v.id === view))) view = 'data';

  let locationId = ['alle', ...data.allowed].includes(place) ? place : (data.allowed.length > 1 ? 'alle' : data.allowed[0]);
  if (!locationId) {
    app.innerHTML = `${header({ view, location: 'alle', profile, query })}<div class="wrap">
      <p class="empty">Je account heeft nog geen toegang tot een locatie. Vraag een beheerder om je toegang te geven.</p></div>`;
    return;
  }
  if (locationId === 'alle' && data.allowed.length === 1) locationId = data.allowed[0];

  if (view === 'beheer') { metaResult(query); loadStatus(); }
  const ctx = { data, location: locationId, profile, query };
  const title = VIEWS.find((v) => v.id === view).label;
  app.innerHTML = `${header({ view, location: locationId, profile, updated: lastUpdated(), query })}
    <div class="wrap">
    ${view === 'data' ? `<h1 class="page-title">${esc(title)}</h1>` : ''}
    <main id="main" class="stack-main">${RENDER[view](ctx)}</main>
  </div>`;
  document.title = `${title} · H&G marketingdashboard`;
}

// Terug van Facebook: melding tonen en de parameters uit het adres halen.
function metaResult(query) {
  const m = query.get('meta');
  if (!m) return;
  const n = query.get('gekoppeld'), ads = query.get('advertentieaccounts'), adsNote = query.get('advertenties'), skip = query.get('overgeslagen');
  beheerUi.linkMsg = {
    ok: `Meta is opnieuw gekoppeld: ${n || 0} accounts${ads !== null ? `, ${ads} advertentieaccounts` : ''}.${skip ? ` Overgeslagen (onbekende pagina): ${skip}.` : ''}${adsNote ? ` Advertenties: ${adsNote}.` : ''}`,
    geweigerd: 'Koppelen afgebroken: de toestemming bij Facebook is niet gegeven.',
    verlopen: 'Koppelen duurde te lang. Probeer het opnieuw.',
    fout: `Koppelen lukte niet: ${query.get('melding') || 'onbekende fout'}`
  }[m] || '';
  history.replaceState(null, '', '#/beheer');
  if (m === 'ok') loadData().then(render).catch(() => {});
}

// Tijdstip van de laatste geslaagde ophaalronde, als "25 nov, 03:30".
function lastUpdated() {
  const t = (data.accounts || []).map((a) => a.last_synced_at).filter(Boolean).sort().pop();
  if (!t) return '';
  const d = new Date(t);
  const day = d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' }).replace('.', '');
  return `${day}, ${d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })}`;
}

// ---------------- inloggen ----------------
function showLogin(mode = 'login', message = '') {
  profile = null;
  app.innerHTML = renderLogin(mode, message);
  document.title = 'Inloggen · H&G marketingdashboard';
}

let toegangslink = '';   // persoonlijke link om een wachtwoord te kiezen: #/toegang/<sleutel>
async function start() {
  const link = location.hash.match(/^#\/toegang\/([\w-]{20,})$/);
  if (link) { toegangslink = link[1]; history.replaceState(null, '', location.pathname); return showLogin('toegang'); }
  const type = auth.takeSessionFromUrl();
  if (type === 'recovery' || type === 'invite') return showLogin('reset');
  const user = await auth.loadUser();
  if (!user) return showLogin();
  app.innerHTML = '<p class="loading">Gegevens laden…</p>';
  try {
    const rows = await db.select('profiles', { select: 'id,email,role', id: `eq.${user.id}` });
    profile = rows[0];
    if (!profile) throw new Error('Geen profiel gevonden voor dit account.');
    // Zonder deze tabel ziet iedereen gewoon alle schermen.
    const [rol] = await db.select('rollen', { select: 'schermen', rol: `eq.${profile.role}` }).catch(() => []);
    profile.schermen = rol?.schermen || null;
    await loadData();
    render();
  } catch (e) {
    showLogin('login', '!' + e.message);
  }
}

// ---------------- knoppen en formulieren ----------------
app.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  const msg = form.parentElement.querySelector('.form-msg') || form.querySelector('.form-msg');
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    if (form.dataset.form === 'login') { await auth.signIn(f.email, f.password); await start(); return; }
    if (form.dataset.form === 'forgot') { await auth.resetPassword(f.email); showLogin('login', 'Als dit adres bekend is, staat er een mail met een link in je inbox.'); return; }
    if (form.dataset.form === 'toegang') { await auth.redeem(toegangslink, f.password); toegangslink = ''; await start(); return; }
    if (form.dataset.form === 'reset') { await auth.setPassword(f.password); await start(); return; }
    if (['invite', 'persoon', 'rol'].includes(form.dataset.form)) await teamForm(form);
  } catch (err) {
    if (msg) { msg.textContent = err.message; msg.className = (msg.className.replace(/\b(ok|error)\b/g, '') + ' error').trim(); }
  } finally {
    button.disabled = false;
  }
});

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  const action = el.dataset.action;
  if (action === 'to-forgot') return showLogin('forgot');
  if (action === 'to-login') return showLogin('login');
  if (action === 'logout') { await auth.signOut(); return showLogin(); }

  if (/^(team|rol)-/.test(action)) return teamKlik(action, el.dataset.id);
  if (action === 'uitleg') { beheerUi.explain = beheerUi.explain === el.dataset.arg ? null : el.dataset.arg; render(); return; }

  if (action === 'meta-connect') {
    beheerUi.busy = true; render();
    try { const { url } = await invoke('meta-connect', { action: 'start', return_to: location.origin }); location.href = url; }
    catch (err) { beheerUi.busy = false; beheerUi.linkMsg = err.message; render(); }
    return;
  }

  if (action === 'nu-ophalen') {
    beheerUi.busy = true; beheerUi.runMsg = 'Bezig met ophalen bij Meta… (dit kan een paar minuten duren)'; render();
    try {
      const org = await invoke('meta-sync', { days: 35 });
      const ads = await invoke('meta-ads-sync', { days: 35 }).catch((e) => ({ status: 'error', reden: e.message }));
      const adsTxt = ads.status === 'overgeslagen' ? `advertenties overgeslagen (${ads.reden})`
        : ads.status === 'error' ? `advertenties mislukt (${ads.error || ads.reden || 'onbekende fout'})`
        : ads.open ? `advertenties: ${ads.open} ${ads.open === 1 ? 'taak' : 'taken'} in de wachtrij, die worden de komende minuten opgehaald`
        : 'advertenties: gelukt';
      beheerUi.runMsg = `Klaar: ${org.accounts} accounts ${org.status === 'ok' ? 'gelukt' : org.status === 'partial' ? 'deels gelukt' : 'mislukt'}; ${adsTxt}.`;
      await loadData();
    } catch (err) { beheerUi.runMsg = err.message; }
    beheerUi.busy = false; render();
  }
});

// Afbeeldingen van Meta verlopen na een paar dagen; een kapot plaatje wordt een leeg vlak.
app.addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName !== 'IMG' || img.dataset.broken) return;
  img.dataset.broken = '1';
  img.removeAttribute('src');
  img.style.visibility = 'hidden';
}, true);

// ---------------- mensen en rollen (Beheer) ----------------
// Eén aanroep van team-beheer: melding tonen, lijst verversen en het formulier bij een fout laten staan.
async function teamActie(plek, payload, goed, veld = null) {
  if (teamUi.bezig) return;
  Object.assign(teamUi, { bezig: true, melding: null, veld }); render();
  try {
    const r = await invoke('team-beheer', payload);
    teamUi.veld = null;
    await loadBeheer();
    const text = goed(r);
    if (text) teamUi.melding = { plek: teamUi.melding?.plek || plek, ok: true, text };
  } catch (err) { teamUi.melding = { plek, ok: false, text: err.message }; }
  teamUi.bezig = false; render();
  if (teamUi.link) app.querySelector('[data-action="team-kopieer"]')?.focus();
}
const toonLink = (r, naam, nieuw) => { teamUi.link = { id: r.id, naam, nieuw, tot: r.verloopt_op, url: `${location.origin}/#/toegang/${r.token}` }; };

function teamForm(form) {
  const f = new FormData(form), id = form.dataset.id || '', naam = String(f.get('naam') || '').trim();
  const velden = { naam, email: String(f.get('email') || '').trim(), rol: f.get('rol'), locaties: f.getAll('locaties'), schermen: ['data', ...f.getAll('schermen')] };
  if (form.dataset.form === 'invite') {
    teamUi.link = null; teamUi.open = null;
    return teamActie('invite', { actie: 'uitnodigen', ...velden }, (r) => { toonLink(r, naam, true); }, { vorm: 'invite', ...velden });
  }
  if (form.dataset.form === 'persoon') return teamActie('persoon', { actie: 'persoon', id, ...velden }, () => 'Opgeslagen.', { vorm: 'persoon', ...velden });
  return teamActie('rol', { actie: 'rol', ...(id ? { rol: id } : {}), naam, schermen: velden.schermen }, () => { teamUi.rol = null; return id ? `De rol ${naam} is aangepast.` : `De rol ${naam} is toegevoegd.`; }, { vorm: 'rol', ...velden });
}

async function teamKlik(action, id) {
  const wie = (data.team || []).find((p) => p.id === id), naam = wie?.naam || String(wie?.email || '').split('@')[0];
  if (action === 'team-kopieer') {
    const veld = document.getElementById('toegangslink'), uit = document.getElementById('kopie-melding');
    try { await navigator.clipboard.writeText(veld.value); uit.textContent = 'Gekopieerd. Je kunt de link nu plakken.'; }
    catch { veld.focus(); veld.select(); uit.textContent = 'Kopiëren lukte niet vanzelf. De link is geselecteerd: kopieer hem met Ctrl+C.'; }
    return;
  }
  if (action === 'team-link') return teamActie('persoon', { actie: 'link', id }, (r) => { toonLink(r, naam, false); });
  if (action === 'team-weg-ja') return teamActie('persoon', { actie: 'verwijderen', id }, () => {
    Object.assign(teamUi, { open: null, weg: null, link: null, melding: { plek: 'team' } }); return `${naam} is verwijderd.`;
  });
  if (action === 'rol-weg-ja') return teamActie('rol', { actie: 'rol-weg', rol: id }, () => { teamUi.rol = null; teamUi.rolWeg = null; return 'De rol is verwijderd.'; });
  Object.assign(teamUi, { melding: null, veld: null });
  if (action === 'team-open') Object.assign(teamUi, { open: teamUi.open === id ? null : id, weg: null, link: null });
  if (action === 'team-weg') teamUi.weg = id;
  if (action === 'team-weg-nee') teamUi.weg = null;
  if (action === 'team-link-dicht') teamUi.link = null;
  if (action === 'rol-open') Object.assign(teamUi, { rol: teamUi.rol === id ? null : id, rolWeg: null });
  if (action === 'rol-weg') teamUi.rolWeg = id;
  render();
}

// Bij Beheer staan de locaties vast; dat volgt de keuze meteen.
app.addEventListener('change', (e) => {
  if (!e.target.matches('[data-rolkeuze]')) return;
  const vak = e.target.form.querySelector('[data-locaties]'), beheer = e.target.value === 'admin';
  vak.disabled = beheer;
  vak.querySelector('[data-beheer-uitleg]').hidden = !beheer;
  if (beheer) for (const c of vak.querySelectorAll('input')) c.checked = true;
});

// Klikken in de gedeelde onderdelen (periode, filters, tabellen, download).
bindComponents(app, () => render());
bindLijnen(app);

// Bij een ander scherm naar boven; bij een ander filter de scrollpositie houden.
let lastView = parseRoute().view;
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#/toegang/')) { start(); return; }
  const v = parseRoute().view;
  render();
  if (v !== lastView) window.scrollTo(0, 0);
  lastView = v;
});
start();
