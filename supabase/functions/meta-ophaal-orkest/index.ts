// =====================================================================
// meta-ophaal-orkest — haalt posts en dagreacties op naar de ruwe laag (schema ruw)
// ---------------------------------------------------------------------
// POST /functions/v1/meta-ophaal-orkest  met header x-sync-secret (starten: select ruw.start(...))
//   { "locatie": "hg", "kanaal": "facebook" | "instagram", "wat": "posts" | "reacties" | "verhalen",
//     "van": "2025-01-01", "tot": "2026-01-01", "ronde": "proef-1", "proef": false }
//   van en tot zijn Nederlandse kalenderdagen, tot telt niet mee.
//   wat = reacties: reacties per dag op de pagina, alleen Facebook; dagen zijn dan Meta-dagen.
//   wat = verhalen: verhalen op de pagina met hun reacties, alleen Facebook.
//   proef = true: alleen tellen, geen posts, cijfers of taken opslaan (wel een pauze bij de limiet).
// Werkt per kalendermaand. Is de tijd op of vraagt Meta rust, dan blijft de maand open en gaat
// dezelfde aanroep later verder. Wat al in de ronde staat, wordt nooit overschreven.
// Haalt niets op tussen 10:00 en 13:30 Nederlandse tijd: dan draaien de dagelijkse rondes.
// Afspraken over tellen, tijd en lege waarden: ophaal/REGELS.md.
// Het antwoord bevat alleen aantallen: geen teksten, links, sleutels of vervolgadressen.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const DAY = 86400000;
const BUDGET = 100000;        // ms per aanroep; daarna geen nieuw verzoek meer
const MAX_USAGE = 50;         // % van Meta's limiet: de rest is voor de dagelijkse rondes
const LIMIT_CODES = new Set([4, 17, 32, 613, 80001, 80002]);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const unix = (ms: number) => String(Math.floor(ms / 1000));

class Pause extends Error {}       // nu stoppen, later verder; geen mislukte poging
class Temporary extends Error {}   // storing bij Meta: later opnieuw, telt als poging
class Refused extends Error {}     // Meta weigert dit verzoek; herhalen helpt niet

async function rpc(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data as any;
}

// ---------- Rust voor Meta en voor de dagelijkse rondes ----------
function dailyRounds() {
  const [h, m] = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date()).split(":").map(Number);
  return h * 60 + m >= 600 && h * 60 + m < 810;
}

function usage(h: Headers) {
  const read = (name: string) => { try { return JSON.parse(h.get(name) ?? "null"); } catch { return null; } };
  const lists = Object.values(read("x-business-use-case-usage") ?? {}).flat() as any[];
  let pct = 0, wait = 0;
  for (const u of [...lists, read("x-app-usage"), read("x-page-usage")]) {
    if (!u) continue;
    pct = Math.max(pct, Number(u.call_count) || 0, Number(u.total_cputime) || 0, Number(u.total_time) || 0);
    wait = Math.max(wait, Number(u.estimated_time_to_regain_access) || 0);
  }
  return { pct, wait };
}

// ---------- Graph ----------
type Params = Record<string, string>;
type Run = { token: string; stopAt: number; calls: number; pct: number; full: boolean };

async function graph(run: Run, address: string, params: Params = {}) {
  if (dailyRounds()) throw new Pause("tussen 10:00 en 13:30 draaien de dagelijkse rondes");
  if (run.full) throw new Pause("genoeg van Meta's limiet gebruikt");
  if (Date.now() > run.stopAt) throw new Pause("tijd van deze aanroep is op");
  const url = new URL(address.startsWith("https://") ? address : `https://graph.facebook.com/${GRAPH}/${address}`);
  if (url.hostname !== "graph.facebook.com") throw new Refused("onverwacht adres");
  // De sleutel gaat in de header, niet in het adres; in vervolgadressen van Meta staat hij wel.
  url.searchParams.delete("access_token");
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  run.calls++;
  let res: Response, body: any;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${run.token}` }, signal: AbortSignal.timeout(30000) });
    body = await res.json();
  } catch { throw new Temporary("geen (leesbaar) antwoord van Meta"); }

  const u = usage(res.headers), e = body?.error, code = Number(e?.code);
  run.pct = Math.max(run.pct, u.pct);
  const limited = LIMIT_CODES.has(code);
  if (limited || u.wait > 0 || u.pct >= MAX_USAGE) {
    run.full = true;    // dit antwoord nog gebruiken, daarna stoppen
    await rpc("ruw_pauze_zetten", { p_minuten: Math.ceil(Math.max(u.wait, limited ? 60 : 30)), p_reden: limited ? `limiet van Meta (code ${code})` : `gebruik ${u.pct}%` });
  }
  if (limited) throw new Pause(`limiet van Meta (code ${code})`);
  if (e || !res.ok) {
    // Alleen de codes: de tekst van Meta kan iets bevatten dat we niet willen bewaren.
    const text = `Meta-fout ${code || res.status}${e?.error_subcode ? "/" + e.error_subcode : ""}`;
    throw e?.is_transient || code === 1 || code === 2 || res.status >= 500 ? new Temporary(text) : new Refused(text);
  }
  return body;
}

// ---------- Posts ----------
const CHANNEL: Record<string, { edge: string; limit: string; fields: string; metrics: string[] }> = {
  facebook: {
    edge: "feed", limit: "25",
    // filter(stream): antwoorden op opmerkingen tellen mee, net als in Business Suite.
    fields: "id,created_time,from{id},message,permalink_url,status_type,attachments{media_type,type},shares,comments.filter(stream).summary(true).limit(0),reactions.summary(true).limit(0)",
    metrics: ["post_total_media_view_unique", "post_media_view"]
  },
  instagram: {
    edge: "media", limit: "25",
    fields: "id,timestamp,caption,permalink,media_type,media_product_type,like_count,comments_count",
    metrics: ["reach", "views", "shares", "saved"]
  }
};
const at = (p: any) => Date.parse(p.created_time ?? p.timestamp);

// Zelfde indeling als meta-sync.
function kind(platform: string, p: any) {
  if (platform === "instagram") {
    return p.media_product_type === "REELS" ? "reel" : p.media_product_type === "STORY" ? "story"
      : p.media_type === "CAROUSEL_ALBUM" ? "carousel" : p.media_type === "VIDEO" ? "video" : "photo";
  }
  const type = p.attachments?.data?.[0]?.media_type;
  return String(p.permalink_url ?? "").includes("/reel/") ? "reel" : type === "video" ? "video" : type === "album" ? "carousel"
    : type === "photo" ? "photo" : type === "link" ? "link" : p.message ? "text" : "other";
}

function readInsights(block: any) {
  const out: Record<string, number | null> = {};
  for (const m of block?.data ?? []) {
    if (m.period && m.period !== "lifetime") continue;
    out[m.name] = int(m.total_value?.value ?? m.values?.[0]?.value);
  }
  return out;
}

// Cijfers van één post apart opvragen; weigert Meta het geheel, dan per cijfer.
async function insightsOf(run: Run, id: string, metrics: string[]) {
  const ask = async (list: string[]) => readInsights(await graph(run, `${id}/insights`, { metric: list.join(","), period: "lifetime" }));
  try { return { values: await ask(metrics), note: null }; }
  catch (e) { if (!(e instanceof Refused)) throw e; }
  const values: Record<string, number | null> = {}, notes: string[] = [];
  for (const m of metrics) {
    try { Object.assign(values, await ask([m])); }
    catch (e) { if (!(e instanceof Refused)) throw e; notes.push(`${m}: ${e.message}`); }
  }
  return { values, note: notes.join("; ") || null };
}

function toRow(platform: string, p: any, v: Record<string, number | null>, note: string | null) {
  const base = { meta_id: String(p.id), gepost_op: new Date(at(p)).toISOString(), soort: kind(platform, p), melding: note };
  return platform === "facebook" ? {
    ...base, soort_meta: [p.status_type, p.attachments?.data?.[0]?.type].filter(Boolean).join(" / ") || null,
    tekst: p.message ?? null, link: p.permalink_url ?? null,
    likes: int(p.reactions?.summary?.total_count), opmerkingen: int(p.comments?.summary?.total_count), gedeeld: int(p.shares?.count),
    opgeslagen: null, bereik: v.post_total_media_view_unique ?? null, weergaven: v.post_media_view ?? null
  } : {
    ...base, soort_meta: [p.media_product_type, p.media_type].filter(Boolean).join(" / ") || null,
    tekst: p.caption ?? null, link: p.permalink ?? null,
    likes: int(p.like_count), opmerkingen: int(p.comments_count), gedeeld: v.shares ?? null,
    opgeslagen: v.saved ?? null, bereik: v.reach ?? null, weergaven: v.views ?? null
  };
}

type Piece = { id?: number; van: string; tot: string; van_utc: string; tot_utc: string };
type Result = { count: Record<string, unknown>; complete: boolean };

async function doPosts(run: Run, acc: any, piece: Piece, round: string, trial: boolean): Promise<Result> {
  const c = CHANNEL[acc.platform], from = Date.parse(piece.van_utc), to = Date.parse(piece.tot_utc);
  const count = { posts: 0, nieuw: 0, van_anderen: 0, zonder_afzender: 0, zonder_datum: 0, soorten: {} as Record<string, number> };
  const seen = new Set<string>();
  const withInsights = `${c.fields},insights.metric(${c.metrics.join(",")}).period(lifetime)`;
  const base = { limit: c.limit, since: unix(from), until: unix(to) };
  let next = `${acc.external_id}/${c.edge}`, first = true;
  while (next) {
    // In een proef zijn de cijfers niet nodig. Weigert Meta de lijst met cijfers, dan de lijst zonder.
    const params = (fields: string): Params => (first ? { ...base, fields } : { fields });
    let page: any, listed = !trial;
    try { page = await graph(run, next, params(trial ? c.fields : withInsights)); }
    catch (e) {
      if (trial || !(e instanceof Refused)) throw e;
      listed = false;
      page = await graph(run, next, params(c.fields));
    }
    const items: any[] = page.data ?? [];
    const mine: any[] = [];
    for (const p of items) {
      if (!Number.isFinite(at(p))) { count.zonder_datum++; continue; }
      if (at(p) < from || at(p) >= to || seen.has(p.id)) continue;
      seen.add(p.id);
      if (acc.platform === "facebook" && p.from?.id !== acc.external_id) {
        if (p.from?.id) count.van_anderen++; else count.zonder_afzender++;
        continue;
      }
      count.posts++;
      const k = kind(acc.platform, p);
      count.soorten[k] = (count.soorten[k] ?? 0) + 1;
      mine.push(p);
    }
    if (!trial && mine.length) {
      const known = new Set((await rpc("ruw_bekend", { p_account: acc.account_id, p_ronde: round, p_ids: mine.map((p) => p.id) }) ?? []) as string[]);
      const rows: any[] = [];
      // Opslaan wat af is, ook als Meta halverwege om een pauze vraagt.
      const save = async () => {
        if (rows.length) count.nieuw += await rpc("ruw_posts_opslaan", { p_account: acc.account_id, p_ronde: round, p_bron: c.edge, p_rijen: rows.splice(0) });
      };
      try {
        for (const p of mine) {
          if (known.has(p.id)) continue;
          const got = listed && p.insights?.data ? { values: readInsights(p.insights), note: null } : await insightsOf(run, p.id, c.metrics);
          rows.push(toRow(acc.platform, p, got.values, got.note));
        }
      } finally { await save(); }
    }
    // Vangnet als Meta de begindatum negeert. Naar de laatste kijken: een vastgezette post kan bovenaan staan.
    const last = items.length ? at(items[items.length - 1]) : NaN;
    next = last < from ? "" : page.paging?.next ?? "";
    first = false;
  }
  return { count, complete: count.zonder_afzender === 0 && count.zonder_datum === 0 };
}

// ---------- Reacties per dag (Facebook) ----------
const REACTIONS = "page_actions_post_reactions_total";
async function doReactions(run: Run, acc: any, piece: Piece, round: string, trial: boolean): Promise<Result> {
  const start = Date.parse(piece.van + "T00:00:00Z"), end = Date.parse(piece.tot + "T00:00:00Z");
  const body = await graph(run, `${acc.external_id}/insights`, { metric: REACTIONS, period: "day", since: unix(start), until: unix(end + 2 * DAY) });
  const days = new Map<string, any>();
  for (const v of body.data?.find((m: any) => m.name === REACTIONS)?.values ?? []) {
    // end_time valt op de ochtend na de dag waar het getal bij hoort.
    const dag = isoDay(Date.parse(v.end_time) - DAY / 2);
    if (dag < piece.van || dag >= piece.tot || v.value == null) continue;
    const parts = typeof v.value === "object" ? v.value : null;
    const numbers = (parts ? Object.values(parts) : [v.value]).filter((n) => int(n) !== null) as number[];
    // Een leeg antwoord ({}) bewaren we als leeg, niet als 0.
    days.set(dag, { dag, eindtijd: v.end_time, soorten: parts, totaal: numbers.length ? numbers.reduce((a, b) => a + b, 0) : null });
  }
  const expected = Math.round((end - start) / DAY);
  const missing: string[] = [];
  for (let t = start; t < end; t += DAY) if (!days.has(isoDay(t))) missing.push(isoDay(t));
  const rows = [...days.values()];
  const count = { dagen: rows.length, verwacht: expected, zonder_getal: rows.filter((r) => r.totaal === null).length, ontbreekt: missing, nieuw: 0 };
  if (!trial && rows.length) count.nieuw = await rpc("ruw_reacties_opslaan", { p_account: acc.account_id, p_ronde: round, p_bron: REACTIONS, p_rijen: rows });
  return { count, complete: missing.length === 0 };
}

// ---------- Verhalen (Facebook) ----------
const STORY = { reacties: "pages_fb_story_thread_lightweight_reactions", gedeeld: "pages_fb_story_shares" };
const sumOf = (v: any) => {   // getal, of een aantal per soort; leeg blijft leeg
  const list = (v && typeof v === "object" ? Object.values(v) : [v]).map(int).filter((n) => n !== null) as number[];
  return list.length ? list.reduce((a, b) => a + b, 0) : null;
};

async function doStories(run: Run, acc: any, piece: Piece, round: string, trial: boolean): Promise<Result> {
  const from = Date.parse(piece.van_utc), to = Date.parse(piece.tot_utc);
  const count = { verhalen: 0, nieuw: 0, zonder_datum: 0, zonder_nummer: 0 };
  const found = new Map<string, number>();
  let page = await graph(run, `${acc.external_id}/stories`, { fields: "post_id,creation_time", since: unix(from), until: unix(to), limit: "100" });
  while (page) {
    for (const s of page.data ?? []) {
      const t = /^\d+$/.test(String(s.creation_time)) ? Number(s.creation_time) * 1000 : Date.parse(s.creation_time);
      if (!Number.isFinite(t)) { count.zonder_datum++; continue; }
      if (t < from || t >= to) continue;
      if (s.post_id) found.set(String(s.post_id), t); else count.zonder_nummer++;
    }
    page = page.paging?.next ? await graph(run, page.paging.next) : null;
  }
  count.verhalen = found.size;
  if (!trial && found.size) {
    const known = new Set((await rpc("ruw_verhalen_bekend", { p_account: acc.account_id, p_ronde: round, p_ids: [...found.keys()] }) ?? []) as string[]);
    const rows: any[] = [];
    const save = async () => {
      if (rows.length) count.nieuw += await rpc("ruw_verhalen_opslaan", { p_account: acc.account_id, p_ronde: round, p_bron: "stories", p_rijen: rows.splice(0) });
    };
    try {
      for (const [id, t] of found) {
        if (known.has(id)) continue;
        const row: any = { meta_id: id, gepost_op: new Date(t).toISOString(), reacties: null, gedeeld: null, melding: null };
        try {
          const body = await graph(run, `${id}/insights`, { metric: Object.values(STORY).join(",") });
          const value = (name: string) => sumOf(body.data?.find((m: any) => m.name === name)?.values?.[0]?.value);
          row.reacties = value(STORY.reacties); row.gedeeld = value(STORY.gedeeld);
        } catch (e) { if (!(e instanceof Refused)) throw e; row.melding = e.message; }
        rows.push(row);
        if (rows.length >= 10) await save();
      }
    } finally { await save(); }
  }
  return { count, complete: count.zonder_datum === 0 && count.zonder_nummer === 0 };
}

// ---------- Ingang ----------
const WORK: Record<string, typeof doPosts> = { posts: doPosts, reacties: doReactions, verhalen: doStories };
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && isoDay(Date.parse(s)) === s;

function check(b: any) {
  if (!["hg", "kbb", "hbvp", "bb"].includes(b.locatie)) return "locatie moet hg, kbb, hbvp of bb zijn";
  if (!(b.kanaal in CHANNEL)) return "kanaal moet facebook of instagram zijn";
  if (!Object.hasOwn(WORK, b.wat ?? "")) return "wat moet posts, reacties of verhalen zijn";
  if (b.wat !== "posts" && b.kanaal !== "facebook") return "reacties per dag en verhalen alleen voor facebook";
  if (!isDate(b.van) || !isDate(b.tot) || b.van >= b.tot || b.van < "2004-01-01") return "geef van en tot als JJJJ-MM-DD, met van voor tot";
  if (b.tot > isoDay(Date.now() + DAY)) return "tot ligt in de toekomst";
  if (typeof b.proef !== "boolean") return "geef proef: true of false";
  if (typeof b.ronde !== "string" || !/^[a-z0-9-]{1,40}$/.test(b.ronde)) return "ronde: kleine letters, cijfers en streepjes, hooguit 40 tekens";
  return null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Alleen POST." }, 405);
  const secret = req.headers.get("x-sync-secret");
  const { data: ok } = secret ? await db.rpc("meta_check_sync_secret", { p_secret: secret }) : { data: false };
  if (!ok) return json({ error: "Geen toegang." }, 403);
  const b = await req.json().catch(() => null) ?? {};
  const wrong = check(b);
  if (wrong) return json({ error: wrong }, 400);

  const months: any[] = [];
  const answer: Record<string, unknown> = { locatie: b.locatie, kanaal: b.kanaal, wat: b.wat, ronde: b.ronde, proef: b.proef, maanden: months };
  try {
    if (dailyRounds()) return json({ ...answer, gestopt: "tussen 10:00 en 13:30 draaien de dagelijkse rondes" });
    const [pause] = await rpc("ruw_pauze_lezen") ?? [];
    if (pause) return json({ ...answer, gestopt: `pauze tot ${pause.wacht_tot}: ${pause.reden}` });
    const acc = (await rpc("meta_accounts_for_sync") ?? []).find((a: any) => a.platform === b.kanaal && a.location_id === b.locatie);
    if (!acc) return json({ error: "Dit account is niet gekoppeld." }, 404);

    const run: Run = { token: acc.access_token, stopAt: Date.now() + BUDGET, calls: 0, pct: 0, full: false };
    const work = WORK[b.wat];
    const range = { p_van: b.van, p_tot: b.tot };
    const key = { p_account: acc.account_id, p_wat: b.wat, p_ronde: b.ronde, ...range };
    const trialPieces: Piece[] = b.proef ? await rpc("ruw_stukken", range) : [];
    if (!b.proef) await rpc("ruw_taken_maken", key);

    while (true) {
      const piece: Piece | undefined = b.proef ? trialPieces.shift() : (await rpc("ruw_taak_pakken", key) ?? [])[0];
      if (!piece) break;
      const report = (status: string, count: unknown, note: string | null, free = false) => b.proef ? null
        : rpc("ruw_taak_melden", { p_id: piece.id, p_status: status, p_telling: count, p_melding: note, p_telt_niet: free });
      const row: any = { van: piece.van, tot: piece.tot };
      months.push(row);
      try {
        const { count, complete } = await work(run, acc, piece, b.ronde, b.proef);
        Object.assign(row, count, complete ? {} : { onvolledig: true });
        await report(complete ? "klaar" : "onvolledig", count, null);
      } catch (e) {
        const message = (e as Error).message, pause = e instanceof Pause;
        row.niet_af = message;
        await report(e instanceof Refused ? "fout" : "open", null, message, pause);
        if (e instanceof Refused) continue;   // deze maand lukt niet; de volgende misschien wel
        answer.gestopt = message;
        if (b.proef) answer.verder_vanaf = piece.van;
        break;
      }
    }
    answer.verzoeken = run.calls;
    answer.gebruik_pct = run.pct;
    if (!b.proef) answer.taken = await rpc("ruw_stand", key);
    return json(answer);
  } catch (e) {
    return json({ ...answer, error: (e as Error).message }, 500);
  }
});
