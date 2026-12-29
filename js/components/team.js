// =====================================================================
// Beheer: wie heeft toegang, en welke rollen zijn er.
// Alleen de weergave. Opslaan gaat via de functie team-beheer (zie app.js).
// =====================================================================
import { LOCATIONS } from '../data.js';
import { LOCATIE_KLEUR } from './keuze.js';
import { esc } from './opmaak.js';

// Schermstaat die een nieuwe weergave overleeft.
//   open: id van de persoon die openstaat · weg: id bij "echt verwijderen?" · rol / rolWeg: hetzelfde voor rollen
//   link: { id, naam, url, tot, nieuw } · melding: { plek, ok, text } · veld: ingevulde velden na een fout
export const teamUi = { open: null, weg: null, rol: null, rolWeg: null, link: null, melding: null, veld: null, bezig: false };
export const SCHERMEN = [['data', 'Data-overzicht'], ['posts', 'Posts'], ['tijdlijn', 'Tijdlijn'], ['regelboek', 'Regelboek'], ['advertenties', 'Advertenties'], ['mini', 'Mini-overzicht']];
const LOCS = ['hg', 'kbb', 'hbvp', 'bb'];
const KLEUR = { admin: ['#EDEAF5', '#3B2D6B'], management: ['#F4F0F9', '#2B1E3F'], marketing: ['#FBEFF1', '#A61F31'] };
const isBeheerRol = (rol) => ['admin', 'beheer'].includes(rol);
const kort = (id) => LOCATIONS.find((l) => l.id === id).short;
const pill = (text, [bg, fg]) => `<span class="pill" style="background:${bg};color:${fg}">${esc(text)}</span>`;
const datum = (t) => new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' });
const uit = () => (teamUi.bezig ? ' disabled' : '');
const melding = (plek) => (teamUi.melding?.plek === plek ? `<p role="status" class="inv-msg ${teamUi.melding.ok ? 'ok' : 'err'}">${esc(teamUi.melding.text)}</p>` : '');
const vink = (name, waarde, label, aan, vast = false) => `<label class="vink"><input type="checkbox" name="${name}" value="${waarde}"${aan ? ' checked' : ''}${vast ? ' disabled' : ''}>${esc(label)}</label>`;
const ziet = (r) => (isBeheerRol(r.rol) ? 'Alles, ook Beheer' : !r.schermen || r.schermen.length >= SCHERMEN.length ? 'Alles behalve Beheer'
  : SCHERMEN.filter(([id]) => r.schermen.includes(id)).map(([, n]) => n).join(', '));

function linkBlok(id) {
  const l = teamUi.link;
  if (!l || l.id !== id) return '';
  return `<div class="linkblok" role="status">
    <b>${l.nieuw ? `Uitnodiging voor ${esc(l.naam)} staat klaar` : `Nieuwe link voor ${esc(l.naam)}`}</b>
    <span class="small">Er is geen mail verstuurd. Kopieer de link en stuur hem alleen naar ${esc(l.naam)} zelf: wie de link heeft, kan het account openen. Hij werkt één keer en is geldig tot en met ${esc(datum(l.tot))}. Een eerdere link werkt niet meer.</span>
    <span class="linkrij"><input type="text" id="toegangslink" readonly value="${esc(l.url)}" aria-label="Persoonlijke link">
      <button type="button" class="btn-accent" data-action="team-kopieer">Link kopiëren</button>
      <button type="button" class="btn-small" data-action="team-link-dicht">Sluiten</button></span>
    <span class="small muted" id="kopie-melding" role="status"></span></div>`;
}

export function TeamKaart({ data, ik }) {
  const u = teamUi, rollen = data.rollen || [], team = data.team || [];
  const rolVan = (rol) => rollen.find((r) => r.rol === (rol === 'beheer' ? 'admin' : rol)) || { rol, naam: rol, schermen: null };
  const opties = (kies) => rollen.map((r) => `<option value="${esc(r.rol)}"${r.rol === kies ? ' selected' : ''}>${esc(r.naam)}</option>`).join('');
  const locVinken = (aan, beheer) => `<fieldset class="vinken" data-locaties${beheer ? ' disabled' : ''}><legend>Locaties</legend>${LOCS.map((id) => vink('locaties', id, kort(id), beheer || aan.includes(id))).join('')}<span class="small muted" data-beheer-uitleg${beheer ? '' : ' hidden'}>Beheer ziet altijd alle locaties.</span></fieldset>`;

  const rij = (p) => {
    const r = rolVan(p.rol), beheer = isBeheerRol(p.rol), locs = beheer ? LOCS : LOCS.filter((id) => (p.locaties || []).includes(id));
    const naam = p.naam || String(p.email || '').split('@')[0], open = u.open === p.id, zelf = p.id === ik;
    const v = open && u.veld?.vorm === 'persoon' ? u.veld : { naam, rol: beheer ? 'admin' : p.rol, locaties: locs };
    const stippen = LOCS.map((id) => `<span class="locdot" title="${esc(kort(id))}" style="background:${locs.includes(id) ? LOCATIE_KLEUR[id].kleur : '#FFFFFF'};border-color:${LOCATIE_KLEUR[id].kleur}"></span>`).join('');
    return `<tr${open ? ' class="open"' : ''}>
      <td class="first"><b>${esc(naam)}</b>${zelf ? ' <span class="small muted">(jij)</span>' : ''}<br><span class="small muted">${esc(p.email)}</span></td>
      <td>${pill(r.naam, KLEUR[r.rol] || ['#EAF1F8', '#24507D'])}</td>
      <td><span class="locdots">${stippen}<span class="small muted">${esc(locs.length === 4 ? 'Alle locaties' : locs.map(kort).join(', ') || 'Geen locaties')}</span></span></td>
      <td>${p.laatst_ingelogd ? pill('Actief', ['#E5F2E8', '#22603A']) : pill('Nog niet ingelogd', ['#FDF1DE', '#8A5A00'])}</td>
      <td class="last r"><button type="button" class="btn-small" data-action="team-open" data-id="${esc(p.id)}" aria-expanded="${open}" aria-label="${open ? 'Sluiten' : 'Aanpassen'}: ${esc(naam)}">${open ? 'Sluiten' : 'Aanpassen'}</button></td>
    </tr>${open ? `<tr class="bewerk"><td colspan="5">
      <form data-form="persoon" data-id="${esc(p.id)}" class="teamvorm" novalidate>
        <label>Naam<input type="text" name="naam" maxlength="120" value="${esc(v.naam)}"></label>
        <label>Rol<select name="rol" data-rolkeuze${zelf ? ' disabled' : ''}>${opties(v.rol)}</select></label>
        ${zelf ? `<input type="hidden" name="rol" value="${esc(v.rol)}">` : ''}
        ${locVinken(v.locaties, isBeheerRol(v.rol))}
        <span class="knoppen"><button type="submit" class="btn-accent"${uit()}>Opslaan</button>
          <button type="button" class="btn-small" data-action="team-link" data-id="${esc(p.id)}"${uit()}>${p.laatst_ingelogd ? 'Nieuwe wachtwoordlink maken' : 'Uitnodigingslink maken'}</button>
          ${zelf ? '<span class="small muted">Je eigen rol aanpassen of jezelf verwijderen kan alleen een andere beheerder.</span>' : `<button type="button" class="btn-small gevaar" data-action="team-weg" data-id="${esc(p.id)}"${uit()}>Verwijderen</button>`}</span>
      </form>
      ${u.weg === p.id ? `<div class="linkblok gevaar" role="alert"><b>${esc(naam)} verwijderen?</b><span class="small">Het account verdwijnt en ${esc(naam)} kan niet meer inloggen. Dit kun je niet terugdraaien. Opnieuw uitnodigen kan wel.</span>
        <span class="linkrij"><button type="button" class="btn-accent" data-action="team-weg-ja" data-id="${esc(p.id)}"${uit()}>Ja, verwijderen</button><button type="button" class="btn-small" data-action="team-weg-nee">Annuleren</button></span></div>` : ''}
      ${melding('persoon')}${linkBlok(p.id)}</td></tr>` : ''}`;
  };

  const inv = u.veld?.vorm === 'invite' ? u.veld : { naam: '', email: '', rol: 'marketing', locaties: LOCS };
  const nieuwLink = u.link?.nieuw ? linkBlok(u.link.id) : '';
  const rolRij = (r) => {
    const n = team.filter((p) => (p.rol === 'beheer' ? 'admin' : p.rol) === r.rol).length, open = u.rol === r.rol;
    return `<div class="rolrij"><span>${pill(r.naam, KLEUR[r.rol] || ['#EAF1F8', '#24507D'])}</span><span class="small muted">${esc(ziet(r))} · ${n === 0 ? 'nog niemand' : n === 1 ? '1 persoon' : `${n} mensen`}</span>
      ${isBeheerRol(r.rol) ? '<span class="small muted">Vaste rol</span>' : `<button type="button" class="btn-small" data-action="rol-open" data-id="${esc(r.rol)}" aria-expanded="${open}" aria-label="${open ? 'Sluiten' : 'Aanpassen'}: rol ${esc(r.naam)}">${open ? 'Sluiten' : 'Aanpassen'}</button>`}</div>${open ? rolVorm(r, n) : ''}`;
  };
  const rolVorm = (r, n) => {
    const v = u.veld?.vorm === 'rol' ? u.veld : { naam: r?.naam || '', schermen: r?.schermen || SCHERMEN.map(([id]) => id) };
    return `<form data-form="rol" data-id="${esc(r?.rol || '')}" class="teamvorm rolvorm" novalidate>
      <label>Naam van de rol<input type="text" name="naam" maxlength="40" value="${esc(v.naam)}" placeholder="Bijvoorbeeld Locatiemanager"></label>
      <fieldset class="vinken"><legend>Ziet deze schermen</legend>${SCHERMEN.map(([id, naam]) => vink('schermen', id, naam, id === 'data' || v.schermen.includes(id), id === 'data')).join('')}</fieldset>
      <span class="knoppen"><button type="submit" class="btn-accent"${uit()}>${r ? 'Opslaan' : 'Rol toevoegen'}</button>
        ${r ? (r.vast ? '<span class="small muted">Deze rol hoort bij het dashboard en kun je niet verwijderen.</span>' : n ? '<span class="small muted">Verwijderen kan als niemand deze rol meer heeft.</span>' : `<button type="button" class="btn-small gevaar" data-action="${u.rolWeg === r.rol ? 'rol-weg-ja' : 'rol-weg'}" data-id="${esc(r.rol)}"${uit()}>${u.rolWeg === r.rol ? 'Zeker weten? Verwijderen' : 'Verwijderen'}</button>`)
          : '<button type="button" class="btn-small" data-action="rol-open" data-id="">Annuleren</button>'}</span>
    </form>${melding('rol')}`;
  };

  return `
  <section class="card flush" aria-labelledby="toegang">
    <div class="card-top"><h2 id="toegang" style="font-size:18px">Wie heeft toegang</h2>
      <p class="small muted" style="margin-top:4px;font-size:14px">Nodig mensen uit, pas hun rol en locaties aan, of haal ze weg.</p></div>
    <form class="invite teamvorm" data-form="invite" novalidate>
      <b class="full">Iemand uitnodigen</b>
      <label>Naam<input type="text" name="naam" maxlength="120" autocomplete="off" value="${esc(inv.naam)}"></label>
      <label>E-mailadres<input type="email" name="email" placeholder="naam@hansgriet.nl" autocomplete="off" value="${esc(inv.email)}"></label>
      <label>Rol<select name="rol" data-rolkeuze>${opties(inv.rol)}</select></label>
      ${locVinken(inv.locaties, isBeheerRol(inv.rol))}
      <span class="knoppen"><button type="submit" class="btn-accent big"${uit()}>Uitnodigingslink maken</button>
        <span class="small muted">Je krijgt een link die je zelf doorstuurt, bijvoorbeeld via WhatsApp. Daarmee kiest de persoon een wachtwoord.</span></span>
      ${melding('invite')}
    </form>
    ${nieuwLink ? `<div class="linkvak">${nieuwLink}</div>` : ''}${melding('team')}
    <div class="tabel-wrap"><table class="tabel team">
      <thead><tr><th class="first"><span class="th-plain">Naam</span></th><th><span class="th-plain">Rol</span></th><th><span class="th-plain">Locaties</span></th><th><span class="th-plain">Status</span></th><th class="last"><span class="sr-only">Aanpassen</span></th></tr></thead>
      <tbody>${team.map(rij).join('') || '<tr><td colspan="5" class="muted first">Nog niemand.</td></tr>'}</tbody></table></div>
  </section>
  <section class="card" aria-labelledby="rollen" style="gap:4px">
    <div class="split" style="margin-bottom:8px"><div><h2 id="rollen" style="font-size:18px">Rollen</h2><p class="small muted" style="font-size:14px">Een rol bepaalt welke schermen iemand ziet. Welke locaties iemand ziet, kies je per persoon.</p></div>
      ${u.rol === '' ? '' : '<button type="button" class="btn-outline" data-action="rol-open" data-id="">Rol toevoegen</button>'}</div>
    ${u.rol === '' ? rolVorm(null, 0) : ''}
    ${u.rol === null ? melding('rol') : ''}
    ${rollen.map(rolRij).join('')}
  </section>`;
}
