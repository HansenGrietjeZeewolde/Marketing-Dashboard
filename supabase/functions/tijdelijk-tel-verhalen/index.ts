// =====================================================================
// tijdelijk-tel-verhalen — geeft Meta oude Facebook-verhalen nog, met hun reacties?
// ---------------------------------------------------------------------
// POST /functions/v1/tijdelijk-tel-verhalen  met header x-sync-secret
//   { "locatie": "hg", "maand": "2025-01" }
// Leest alleen bij Meta en slaat niets op. Het antwoord bevat alleen aantallen.
// Mag weg zodra de vraag beantwoord is.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const METRICS = ["pages_fb_story_thread_lightweight_reactions", "pages_fb_story_shares"];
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

// Een leeg antwoord is iets anders dan 0.
function number(v: any): number | null {
  if (typeof v === "number") return v;
  const list = v && typeof v === "object" ? Object.values(v).filter((n) => typeof n === "number") as number[] : [];
  return list.length ? list.reduce((a, b) => a + b, 0) : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Alleen POST." }, 405);
  const secret = req.headers.get("x-sync-secret");
  const { data: ok } = secret ? await db.rpc("meta_check_sync_secret", { p_secret: secret }) : { data: false };
  if (!ok) return json({ error: "Geen toegang." }, 403);
  const b = await req.json().catch(() => null) ?? {};
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(b.maand ?? "")) return json({ error: "geef maand als JJJJ-MM" }, 400);
  const { data: pause } = await db.rpc("ruw_pauze_lezen");
  if (pause?.length) return json({ gestopt: "pauze vanwege Meta's limiet" });
  const { data: accounts, error } = await db.rpc("meta_accounts_for_sync");
  if (error) return json({ error: "accounts niet te lezen" }, 500);
  const acc = (accounts ?? []).find((a: any) => a.platform === "facebook" && a.location_id === b.locatie);
  if (!acc) return json({ error: "onbekende locatie" }, 404);

  pct = 0; stopAt = Date.now() + 100000;
  const [y, m] = b.maand.split("-").map(Number);
  const from = Date.UTC(y, m - 1, 1), to = Date.UTC(y, m, 1);
  const out = { locatie: b.locatie, maand: b.maand, verhalen: 0, buiten_maand: 0, eerste: "", laatste: "", status: {} as Record<string, number>,
    bekeken: 0, cijfers: Object.fromEntries(METRICS.map((k) => [k, { met_getal: 0, waarvan_0: 0, leeg: 0, som: 0 }])) as Record<string, any>,
    geweigerd: {} as Record<string, number>, gestopt: "", gebruik_pct: 0 };
  try {
    const ids = new Set<string>();
    let page = await graph(`${acc.external_id}/stories`, acc.access_token, {
      fields: "post_id,status,creation_time", since: String(from / 1000), until: String(to / 1000), limit: "100" });
    while (page) {
      for (const s of page.data ?? []) {
        const t = /^\d+$/.test(String(s.creation_time)) ? Number(s.creation_time) * 1000 : Date.parse(s.creation_time);
        if (t < from || t >= to) { out.buiten_maand++; continue; }
        const id = s.post_id ?? s.id;
        if (!id || ids.has(id)) continue;
        ids.add(id);
        out.status[s.status ?? "onbekend"] = (out.status[s.status ?? "onbekend"] ?? 0) + 1;
        const day = Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : "";
        if (day && (!out.eerste || day < out.eerste)) out.eerste = day;
        if (day > out.laatste) out.laatste = day;
      }
      page = page.paging?.next ? await graph(page.paging.next, acc.access_token) : null;
    }
    out.verhalen = ids.size;
    const todo = [...ids];
    while (todo.length) {
      await Promise.all(todo.splice(0, 5).map(async (id) => {
        try {
          const r = await graph(`${id}/insights`, acc.access_token, { metric: METRICS.join(",") });
          out.bekeken++;
          for (const k of METRICS) {
            const n = number(r.data?.find((x: any) => x.name === k)?.values?.[0]?.value), c = out.cijfers[k];
            if (n === null) c.leeg++; else { c.met_getal++; c.som += n; if (n === 0) c.waarvan_0++; }
          }
        } catch (e) {
          if (e instanceof Stop) throw e;
          const k = (e as Error).message;
          out.geweigerd[k] = (out.geweigerd[k] ?? 0) + 1;
        }
      }));
    }
  } catch (e) { out.gestopt = (e as Error).message; }
  out.gebruik_pct = pct;
  return json(out);
});
