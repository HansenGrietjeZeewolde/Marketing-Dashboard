// =====================================================================
// meta-maandbereik — uniek bereik per kalendermaand (Instagram en Facebook)
// ---------------------------------------------------------------------
// POST /functions/v1/meta-maandbereik  met header x-sync-secret
//   {}                                      vorige en lopende maand, beide kanalen
//   { "months": ["2025-01", ...] }          bepaalde maanden (hooguit 12)
//   { "platform": "facebook" }              alleen dat kanaal
//   { "months": [...], "proef": true }      alleen ophalen, niets opslaan
// Schrijft uitsluitend naar account_month_totals en raakt account_daily nooit aan.
// Levert Meta niets (of 0 over de hele maand), dan blijft staan wat er stond.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";
import { defaultMonths, facebookRange, monthRange } from "./periode.ts";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

async function reachOf(acc: any, since: number, until: number): Promise<number | null> {
  const fb = acc.platform === "facebook";
  const url = new URL(`https://graph.facebook.com/${GRAPH}/${acc.external_id}/insights`);
  const params = fb
    ? { metric: "page_total_media_view_unique", period: "total_over_range", since, until }
    : { metric: "reach", metric_type: "total_value", period: "day", since, until };
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  // Token in de header, niet in het adres: dan kan het niet in een foutmelding belanden.
  const res = await fetch(url, { headers: { Authorization: `Bearer ${acc.access_token}` } });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(body.error?.message ?? `Graph-fout ${res.status}`);
  const value = fb ? body.data?.[0]?.values?.[0]?.value : body.data?.[0]?.total_value?.value;
  return typeof value === "number" && value > 0 ? value : null;
}

async function syncAccount(acc: any, months: string[], dry: boolean) {
  const out: any[] = [];
  for (const month of months) {
    const row: any = { location: acc.location_id, platform: acc.platform, month };
    out.push(row);
    try {
      const range = acc.platform === "facebook" ? facebookRange(month) : monthRange(month);
      if (!range) { row.skipped = "geen hele maand of dag"; continue; }
      row.reach = await reachOf(acc, range.since, range.until);
      if (dry || row.reach === null) continue;
      const { error } = await db.from("account_month_totals").upsert({
        account_id: acc.account_id, location_id: acc.location_id, platform: acc.platform,
        month: `${month}-01`, reach: row.reach, reach_until: range.day, updated_at: new Date().toISOString()
      }, { onConflict: "account_id,month" });
      if (error) throw new Error(error.message);
    } catch (e) { row.error = (e as Error).message; }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Alleen POST." }, 405);
  const secret = req.headers.get("x-sync-secret");
  const { data: ok } = secret ? await db.rpc("meta_check_sync_secret", { p_secret: secret }) : { data: false };
  if (!ok) return json({ error: "Geen toegang." }, 403);

  const body = await req.json().catch(() => ({}));
  const months: string[] = Array.isArray(body.months) ? body.months : defaultMonths();
  if (!months.length || months.length > 12) return json({ error: "Geef 1 tot 12 maanden." }, 400);

  const { data: accounts, error } = await db.rpc("meta_accounts_for_sync");
  if (error) return json({ error: error.message }, 500);
  const chosen = (accounts ?? []).filter((a: any) => !["facebook", "instagram"].includes(body.platform) || a.platform === body.platform);
  const results = (await Promise.all(chosen.map((a: any) => syncAccount(a, months, body.proef === true)))).flat();
  const errors = results.filter((r) => r.error).length;
  return json({ proef: body.proef === true, errors, results }, errors ? 207 : 200);
});
