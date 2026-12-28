// =====================================================================
// meta-facebook-interacties — zelf berekende Facebook-interacties per kalendermaand
// ---------------------------------------------------------------------
// POST /functions/v1/meta-facebook-interacties  met header x-sync-secret
//   {}                                      vorige en lopende maand
//   { "months": ["2025-09", ...] }          bepaalde maanden (hooguit 4)
//   { "months": [...], "proef": true }      alleen ophalen, niets opslaan
// Meta levert "Interacties met content" uit Business Suite niet via de koppeling. Dit telt op:
//   likes en andere reacties op de dag waarop ze gegeven zijn, opmerkingen van die maand op
//   posts van het laatste half jaar, gedeelde posts, reacties op en delen van verhalen, en de
//   opmerkingen en opslagacties uit de advertenties.
// Opgeslagen gewone posts ontbreken: het totaal is een benadering en lager dan bij Meta.
// Schrijft alleen account_month_totals.interactions_calc en interactions_calc_until (migratie 20261223100000). Mislukt er iets, dan blijft het
// vorige cijfer staan: nooit een half cijfer.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const FROM = "2025-09";    // zelfde begin als de Instagram-interacties
const DAY = 86400000;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const unix = (ms: number) => String(Math.floor(ms / 1000));
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function graph(path: string, token: string, params: Record<string, string> = {}) {
  const url = new URL(path.startsWith("https://graph.facebook.com/") ? path : `https://graph.facebook.com/${GRAPH}/${path}`);
  url.searchParams.delete("access_token");   // zit in vervolgadressen van Meta
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  // Token in de header, niet in het adres: dan kan het niet in een foutmelding belanden.
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(body.error?.message ?? `Graph-fout ${res.status}`);
  return body;
}

async function all(first: any, token: string) {
  const rows = [...(first?.data ?? [])];
  for (let next = first?.paging?.next; next;) {
    const page = await graph(next, token);
    rows.push(...(page.data ?? []));
    next = page.paging?.next;
  }
  return rows;
}
const total = (v: any): number => typeof v === "number" ? v
  : v && typeof v === "object" ? Object.values(v).reduce((a: number, n) => a + (Number(n) || 0), 0) : 0;

async function calc(acc: any, month: string) {
  const t = acc.access_token, id = acc.external_id;
  const [y, m] = month.split("-").map(Number);
  const start = Date.UTC(y, m - 1, 1);
  const end = Math.min(Date.UTC(y, m, 1), Date.parse(isoDay(Date.now()) + "T00:00:00Z"));
  if (end <= start) return null;
  const inMonth = (iso: string) => { const s = Date.parse(iso); return s >= start && s < end; };

  // end_time valt op de ochtend na de dag waar het getal bij hoort.
  const daily = await graph(`${id}/insights`, t, { metric: "page_actions_post_reactions_total", period: "day", since: unix(start), until: unix(end + 2 * DAY) });
  const values = (daily.data?.[0]?.values ?? []).filter((v: any) => inMonth(isoDay(Date.parse(v.end_time) - DAY / 2) + "T00:00:00Z"));
  if (!values.length) return null;
  const reactions = values.reduce((a: number, v: any) => a + total(v.value), 0);

  let comments = 0, shares = 0;
  const posts = await all(await graph(`${id}/posts`, t, {
    fields: `created_time,shares,comments.filter(stream).since(${unix(start)}).until(${unix(end)}).limit(100){created_time}`,
    since: unix(Date.UTC(y, m - 6, 1)), until: unix(end), limit: "50"
  }), t);
  for (const p of posts) {
    comments += (await all(p.comments, t)).filter((c: any) => inMonth(c.created_time)).length;
    if (inMonth(p.created_time)) shares += p.shares?.count ?? 0;
  }

  const stories = (await all(await graph(`${id}/stories`, t, { since: unix(start), until: unix(end), limit: "100" }), t)).map((s: any) => s.post_id ?? s.id).filter(Boolean);
  let story = 0;
  for (let i = 0; i < stories.length; i += 5) {
    const parts = await Promise.all(stories.slice(i, i + 5).map((s: string) =>
      graph(`${s}/insights`, t, { metric: "pages_fb_story_thread_lightweight_reactions,pages_fb_story_shares" })));
    for (const b of parts) for (const x of b.data ?? []) story += total(x.values?.[0]?.value);
  }

  const { data: ads, error } = await db.rpc("fb_ad_comments_saves", { p_location: acc.location_id, p_from: isoDay(start), p_to: isoDay(end - DAY) });
  if (error) throw new Error(error.message);
  const ad = Number(ads) || 0;
  return { tot: isoDay(end - DAY), totaal: reactions + comments + shares + story + ad, reactions, comments, shares, story, ad, verhalen: stories.length };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Alleen POST." }, 405);
  const secret = req.headers.get("x-sync-secret");
  const { data: ok } = secret ? await db.rpc("meta_check_sync_secret", { p_secret: secret }) : { data: false };
  if (!ok) return json({ error: "Geen toegang." }, 403);
  const body = await req.json().catch(() => ({}));

  const now = new Date();
  const months: string[] = Array.isArray(body.months) ? body.months
    : [-1, 0].map((d) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + d, 1)).toISOString().slice(0, 7));
  if (!months.length || months.length > 4 || months.some((m) => !/^20\d\d-(0[1-9]|1[0-2])$/.test(m) || m < FROM)) {
    return json({ error: `Geef 1 tot 4 maanden vanaf ${FROM}.` }, 400);
  }
  const { data: accounts, error } = await db.rpc("meta_accounts_for_sync");
  if (error) return json({ error: error.message }, 500);

  const pages = (accounts ?? []).filter((a: any) => a.platform === "facebook");
  const results = (await Promise.all(pages.map(async (acc: any) => {
    const out: any[] = [];
    for (const month of months) {
      const row: any = { location: acc.location_id, month };
      out.push(row);
      try {
        const c = await calc(acc, month);
        if (!c) { row.skipped = "geen cijfers"; continue; }
        Object.assign(row, c);
        if (body.proef === true) continue;
        // updated_at hoort bij het bereik en blijft daarom ongemoeid.
        const { error: uErr } = await db.from("account_month_totals").upsert({
          account_id: acc.account_id, location_id: acc.location_id, platform: "facebook", month: `${month}-01`, interactions_calc: c.totaal,
          interactions_calc_until: c.tot   // laatste dag die meetelt; nodig voor de verwachting van de lopende maand
        }, { onConflict: "account_id,month" });
        if (uErr) throw new Error(uErr.message);
      } catch (e) { row.error = (e as Error).message; }
    }
    return out;
  }))).flat();
  const errors = results.filter((r) => r.error).length;
  return json({ proef: body.proef === true, errors, results }, errors ? 207 : 200);
});
