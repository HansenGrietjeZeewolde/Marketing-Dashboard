// =====================================================================
// tijdelijk-tel-posts — welke lijst van Meta geeft oude Facebook-posts compleet?
// ---------------------------------------------------------------------
// POST /functions/v1/tijdelijk-tel-posts  met header x-sync-secret
//   { "locatie": "bb", "jaar": 2018 }                      telt alle lijsten hieronder
//   { "locatie": "bb", "jaar": 2018, "lijsten": ["feed"] } telt alleen deze
// Leest alleen bij Meta en slaat niets op. Het antwoord bevat aantallen, en van posts die niet in elke
// lijst staan alleen tijdstip, soort en of er tekst is: geen teksten, links of nummers.
// Mag weg zodra de vraag beantwoord is.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
class Stop extends Error {}
let pct = 0, stopAt = 0;

function dailyRounds() {
  const [h, m] = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date()).split(":").map(Number);
  return h * 60 + m >= 600 && h * 60 + m < 810;
}

async function graph(address: string, token: string, params: Record<string, string> = {}) {
  if (dailyRounds()) throw new Stop("dagelijkse rondes");
  if (pct >= 50) throw new Stop("genoeg van Meta's limiet gebruikt");
  if (Date.now() > stopAt) throw new Stop("tijd op");
  const url = new URL(address.startsWith("https://") ? address : `https://graph.facebook.com/${GRAPH}/${address}`);
  if (url.hostname !== "graph.facebook.com") throw new Error("onverwacht adres");
  url.searchParams.delete("access_token");   // zit in vervolgadressen van Meta; de sleutel gaat in de header
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  let res: Response, body: any;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) });
    body = await res.json();
  } catch { throw new Error("geen antwoord"); }
  for (const name of ["x-app-usage", "x-page-usage", "x-business-use-case-usage"]) {
    let u: any; try { u = JSON.parse(res.headers.get(name) ?? "null"); } catch { u = null; }
    for (const x of name.startsWith("x-business") ? Object.values(u ?? {}).flat() as any[] : [u]) {
      pct = Math.max(pct, Number(x?.call_count) || 0, Number(x?.total_cputime) || 0, Number(x?.total_time) || 0);
    }
  }
  const e = body?.error;
  if ([4, 17, 32, 613, 80001, 80002].includes(Number(e?.code))) throw new Stop(`limiet van Meta (${e.code})`);
  if (e || !res.ok) throw new Error(`Meta-fout ${e?.code ?? res.status}${e?.error_subcode ? "/" + e.error_subcode : ""}`);
  return body;
}

// feed is wat meta-ophaal-orkest gebruikt: per maand. feed_jaar: zelfde lijst, in één keer over het hele jaar.
// feed_verborgen: vraagt ook posts die op de tijdlijn verborgen zijn.
const LISTS: Record<string, { edge: string; year?: boolean; extra?: Record<string, string> }> = {
  feed: { edge: "feed" },
  published_posts: { edge: "published_posts" },
  posts: { edge: "posts" },
  feed_jaar: { edge: "feed", year: true },
  feed_verborgen: { edge: "feed", year: true, extra: { include_hidden: "true" } }
};
const FIELDS = "id,created_time,from{id},status_type,message,is_hidden,is_published";
const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", dateStyle: "short", timeStyle: "short" });
// Eerste van de maand om middernacht in Nederland; dan is het altijd winter- of zomertijd, dus UTC+1 of +2.
const monthStart = (y: number, m: number) => {
  const t = Date.UTC(y, m, 1) - 3600000;
  return local.format(t).endsWith("00:00") ? t : t - 3600000;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Alleen POST." }, 405);
  const secret = req.headers.get("x-sync-secret");
  const { data: ok } = secret ? await db.rpc("meta_check_sync_secret", { p_secret: secret }) : { data: false };
  if (!ok) return json({ error: "Geen toegang." }, 403);
  const b = await req.json().catch(() => null) ?? {};
  if (!Number.isInteger(b.jaar) || b.jaar < 2004 || b.jaar > new Date().getFullYear()) return json({ error: "geef jaar als getal" }, 400);
  const names: string[] = b.lijsten ?? Object.keys(LISTS);
  if (!Array.isArray(names) || !names.length || names.some((n) => !Object.hasOwn(LISTS, n))) return json({ error: "onbekende lijst" }, 400);
  const { data: pause, error: pauseError } = await db.rpc("ruw_pauze_lezen");
  if (pauseError) return json({ error: "pauze niet te lezen" }, 500);
  if (pause?.length) return json({ gestopt: "pauze vanwege Meta's limiet" });
  const { data: accounts, error } = await db.rpc("meta_accounts_for_sync");
  if (error) return json({ error: "accounts niet te lezen" }, 500);
  const acc = (accounts ?? []).find((a: any) => a.platform === "facebook" && a.location_id === b.locatie);
  if (!acc) return json({ error: "onbekende locatie" }, 404);

  pct = 0; stopAt = Date.now() + 100000;
  const starts = Array.from({ length: 13 }, (_, m) => monthStart(b.jaar, m));
  const seen = new Map<string, { t: number; type: string; text: boolean; hidden: unknown; published: unknown; lists: Set<string> }>();
  const lists: Record<string, any> = {}, done: string[] = [];
  let stopped = "";
  for (const name of names) {
    const list = LISTS[name];
    const out: any = lists[name] = { posts: 0, per_maand: Array(12).fill(0), van_anderen: 0, zonder_afzender: 0, buiten_periode: 0, dubbel: 0, paginas: 0 };
    const ids = new Set<string>();
    try {
      const windows = list.year ? [[starts[0], starts[12]]] : starts.slice(0, 12).map((s, i) => [s, starts[i + 1]]);
      for (const [from, to] of windows) {
        let page = await graph(`${acc.external_id}/${list.edge}`, acc.access_token,
          { fields: FIELDS, limit: list.year ? "100" : "25", since: String(from / 1000), until: String(to / 1000), ...list.extra });
        while (page) {
          out.paginas++;
          for (const p of page.data ?? []) {
            const t = Date.parse(p.created_time);
            if (!(t >= from && t < to)) { out.buiten_periode++; continue; }
            if (ids.has(p.id)) { out.dubbel++; continue; }
            ids.add(p.id);
            if (p.from?.id !== acc.external_id) { if (p.from?.id) out.van_anderen++; else out.zonder_afzender++; continue; }
            out.posts++;
            out.per_maand[starts.findLastIndex((s) => s <= t)]++;
            const row = seen.get(p.id) ?? { t, type: p.status_type ?? "onbekend", text: !!p.message, hidden: p.is_hidden ?? null, published: p.is_published ?? null, lists: new Set<string>() };
            row.lists.add(name); seen.set(p.id, row);
          }
          page = page.paging?.next ? await graph(page.paging.next, acc.access_token) : null;
        }
      }
      done.push(name);
    } catch (e) {
      out.niet_af = (e as Error).message;
      if (e instanceof Stop) { stopped = out.niet_af; break; }
    }
  }
  // Alleen lijsten die helemaal geteld zijn, anders lijkt een post te ontbreken die nog niet bekeken is.
  const differences = [...seen.values()].filter((r) => done.some((n) => r.lists.has(n)) && done.some((n) => !r.lists.has(n))).sort((x, y) => x.t - y.t)
    .map((r) => ({ op: local.format(r.t), soort: r.type, tekst: r.text, verborgen: r.hidden, gepubliceerd: r.published, wel_in: done.filter((n) => r.lists.has(n)), niet_in: done.filter((n) => !r.lists.has(n)) }));
  return json({ locatie: b.locatie, jaar: b.jaar, lijsten: lists, samen: [...seen.values()].filter((r) => done.some((n) => r.lists.has(n))).length,
    verschillen: differences, gestopt: stopped, gebruik_pct: pct });
});
