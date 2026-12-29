// =====================================================================
// Scherm: Beheer (ontwerp: ontwerp/portaalstijl/PDef-Beheer.dc.html)
// Wie heeft toegang (+ uitnodigen) · Koppelingen · Ophaalrondes.
// Alleen voor de rol beheer (in de database nog 'admin').
// =====================================================================
import { TeamKaart } from '../components/team.js';
import { esc, nl } from '../components/opmaak.js';

// Tijdelijke schermstaat (meldingen, uitleg open; mensen en rollen: zie components/team.js) die een nieuwe weergave overleeft.
export const beheerUi = { explain: null, linkMsg: '', runMsg: '', status: null, busy: false };

const OK = ['#E7F3EA', '#22603A'], OFF = ['#F4F0F9', '#6B5E7A'], WARN = ['#FFF1DC', '#7A4E0B'], ERR = ['#FBE7E5', '#9B2C24'];
const pill = (text, [bg, fg]) => `<span class="pill" style="background:${bg};color:${fg}">${esc(text)}</span>`;
const dayLabel = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');

function when(t) {
  const d = new Date(t);
  const day = d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' }).replace('.', '');
  return `${day} ${d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })}`;
}

export function renderBeheer({ data, profile }) {
  const u = beheerUi;

  // ---------- koppelingen ----------
  const metaAccounts = (data.accounts || []).filter((a) => a.connected).length;
  const conn = data.metaConnection;
  const ads = (data.adAccounts || []).filter((a) => a.connected && a.has_campaigns !== false);
  // Hoe ver is de historie? Het account dat het verst achterloopt telt.
  const until = ads.map((a) => a.synced_until || '').sort()[0];
  const yesterday = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const adsProgress = !ads.length ? '' : !until ? 'historie wordt opgehaald'
    : until < yesterday ? `historie wordt opgehaald, binnen t/m ${dayLabel(until)}` : `bijgewerkt t/m ${dayLabel(until)}`;
  const st = u.status;   // { ai, tiktok } van meta-connect, of null zolang onbekend
  const links = [
    { key: 'meta', name: 'Meta – Facebook en Instagram', status: metaAccounts ? ['Gekoppeld', OK] : ['Niet gekoppeld', OFF],
      note: metaAccounts ? `${metaAccounts} accounts · koppeling op naam van ${conn?.connected_by || 'de beheerder'}` : 'Koppel de Facebookpagina’s en Instagram-accounts',
      action: metaAccounts ? 'Opnieuw koppelen' : 'Koppelen', act: 'meta-connect' },
    { key: 'ads', name: 'Meta – advertenties', status: ads.length ? ['Gekoppeld', OK] : ['Niet gekoppeld', OFF],
      note: ads.length ? [`${ads.length} ${ads.length === 1 ? 'advertentieaccount' : 'advertentieaccounts'} · recht ads_read`, adsProgress].filter(Boolean).join(' · ') : 'Nodig voor het tabblad Advertenties (recht ads_read)',
      action: ads.length ? 'Opnieuw koppelen' : 'Koppelen', act: 'meta-connect' },
    { key: 'ai', name: 'AI-samenvatting', status: st === null ? ['Controleren…', OFF] : st.ai ? ['Actief', OK] : ['Sleutel ontbreekt', WARN],
      note: u.explain === 'ai' ? 'Maak een sleutel aan in de Anthropic Console en zet die als ANTHROPIC_API_KEY bij de geheimen van Supabase. Daarna verschijnt de samenvatting vanzelf.'
        : st?.ai ? 'Sleutel staat in Supabase' : 'ANTHROPIC_API_KEY in Supabase zetten',
      action: u.explain === 'ai' ? 'Sluiten' : 'Uitleg', act: 'uitleg', arg: 'ai' },
    { key: 'tiktok', name: 'TikTok', status: st?.tiktok ? ['Gekoppeld', OK] : ['Niet gekoppeld', OFF],
      note: u.explain === 'tiktok' ? 'De TikTok-koppeling volgt later. Daarvoor is een eigen developer-account bij TikTok nodig; zodra dat er is, komt hier de knop om te koppelen.' : 'Eigen developer-account bij TikTok nodig',
      action: u.explain === 'tiktok' ? 'Sluiten' : 'Koppelen', act: 'uitleg', arg: 'tiktok' }
  ].map((k) => `<div class="link-row">
      <span class="b">${esc(k.name)}</span>${pill(k.status[0], k.status[1])}
      <span class="small muted">${esc(k.note)}</span>
      <button type="button" class="btn-small" data-action="${k.act}"${k.arg ? ` data-arg="${k.arg}"` : ''}${u.busy ? ' disabled' : ''}>${esc(k.action)}</button>
    </div>`).join('');

  // ---------- ophaalrondes ----------
  const runs = (data.syncRuns || []).slice(0, 4).map((r) => {
    const ads = /advertenties/.test(r.triggered_by || '');
    const how = /^beheerder/.test(r.triggered_by || '') ? 'Handmatig' : 'Automatisch';
    const det = Array.isArray(r.details) ? r.details : [];
    const posts = det.reduce((a, d) => a + (Number(d.posts) || 0), 0);
    const busy = !r.finished_at || r.status === 'running';
    const rows = det.reduce((a, d) => a + (Number(d.rows) || 0), 0);
    const what = [how, ads ? 'advertenties' : '', busy && ads ? 'wachtrij loopt' : `${det.length} ${det.length === 1 ? 'account' : 'accounts'}`,
      ads && !busy && rows ? `${nl(rows)} regels` : '',
      !ads && how === 'Handmatig' && posts ? `${nl(posts)} posts` : ''].filter(Boolean).join(' · ');
    const s = busy ? ['Bezig', OFF] : r.status === 'ok' ? ['Gelukt', OK] : r.status === 'partial' ? ['Deels gelukt', WARN] : ['Mislukt', ERR];
    const err = det.filter((d) => d.error).map((d) => d.error).slice(0, 1).join('');
    return `<div class="run-row"><span>${esc(when(r.started_at))}</span><span class="muted" title="${esc(err)}">${esc(what)}</span>${pill(s[0], s[1])}</div>`;
  }).join('') || '<p class="small muted">Nog geen ophaalrondes.</p>';

  // ---------- waarschuwing: te lang niet opgehaald ----------
  const OUD = 26 * 3600000;
  const late = (t) => !t || Date.now() - new Date(t).getTime() > OUD;
  const lastOk = (data.syncRuns || []).find((r) => r.status === 'ok' && r.finished_at && !/advertenties/.test(r.triggered_by || ''))?.finished_at;
  const lastReach = (data.monthTotals || []).map((r) => r.updated_at).filter(Boolean).sort().pop();
  const warns = [
    late(lastOk) ? `De cijfers van Facebook en Instagram zijn al meer dan 26 uur niet volledig opgehaald${lastOk ? ` (laatst gelukt: ${when(lastOk)})` : ''}.` : '',
    data.monthTotals && late(lastReach) ? `Het maandbereik is al meer dan 26 uur niet bijgewerkt${lastReach ? ` (laatst: ${when(lastReach)})` : ''}.` : ''
  ].filter(Boolean).map((t) => `<div role="alert" class="note" style="background:${WARN[0]};color:${WARN[1]}">${esc(t)}</div>`).join('');

  return `
  <div class="page-head"><h1>Beheer</h1><p class="sub">Wie toegang heeft, welke koppelingen actief zijn en wanneer er is opgehaald.</p></div>
  ${warns}
  ${u.linkMsg ? `<div role="status" class="note">${esc(u.linkMsg)}</div>` : ''}

  ${TeamKaart({ data, ik: profile.id })}

  <section class="grid2 start">
    <div class="card" style="gap:4px"><h2 style="font-size:18px;margin-bottom:10px">Koppelingen</h2>${links}</div>
    <div class="card" style="gap:4px">
      <div class="split" style="margin-bottom:10px"><h2 style="font-size:18px">Ophaalrondes</h2>
        <button type="button" class="btn-accent big" data-action="nu-ophalen"${u.busy ? ' disabled' : ''}>${u.busy ? 'Bezig…' : 'Nu ophalen'}</button></div>
      ${u.runMsg ? `<p role="status" class="small">${esc(u.runMsg)}</p>` : ''}
      ${runs}
      <p class="small muted" style="margin-top:8px">Elke dag om 10:30 (zomertijd 11:30) de laatste 35 dagen; op zondag 90 dagen. Advertenties elke nacht om 03:45.</p>
    </div>
  </section>`;
}
