// =====================================================================
// meta-ads-sync — haalt elke nacht de advertentiecijfers op bij Meta
// ---------------------------------------------------------------------
// Aanroep:  POST /functions/v1/meta-ads-sync   body: { "days": 35 }
//   - door de nachtelijke cron ná de organische ronde (header x-sync-secret), of
//   - door een beheerder via "Nu ophalen" in Beheer.
// Gebruikt de langlevende gebruikerssleutel die meta-connect in
// private.meta_user_tokens bewaart (nooit in de browser).
// Per advertentieaccount:
//   - pixel aanwezig? (nodig voor conversies)
//   - campagnes (doel, status, looptijd) en de locatie: uit de naam
//     ("HG – …", "KBB – …", "BB – …", "HBVP – …"), anders uit de pagina van
//     de gepromote post; een handmatig gekozen locatie blijft staan
//   - advertenties en hun post (gepromote post of losse advertentiepost)
//   - dagcijfers per advertentie en platform (uitgaven, weergaven, bereik,
//     linkklikken, interacties, conversies)
// De eerste keer haalt hij alles op vanaf januari 2025.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SYNC_SECRET = Deno.env.get("SYNC_SECRET") ?? "";
const FIRST_DAY = "2025-01-01";
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// ---------- Graph ----------
type Params = Record<string, string | number>;
async function graph(path: string, token: string, params: Params = {}) {
  const url = new URL(path.startsWith("http") ? path : `https://graph.facebook.com/${GRAPH}/${path}`);
  if (!path.startsWith("http")) {
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));
    url.searchParams.set("access_token", token);
  }
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(body.error?.message ?? `Graph-fout ${res.status}`);
  return body;
}
async function all(path: string, token: string, params: Params) {
  const rows: any[] = [];
  let page = await graph(path, token, params);
  while (page) {
    rows.push(...(page.data ?? []));
    page = page.paging?.next ? await graph(page.paging.next, token) : null;
  }
  return rows;
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const int = (v: unknown) => Math.round(Number(v) || 0);
const act = (list: any[] | undefined, type: string) => Number(list?.find((a) => a.action_type === type)?.value ?? 0);
const firstOf = (list: any[] | undefined, types: string[]) => Math.max(0, ...types.map((t) => act(list, t)));
const interactionsOf = (a: any[] | undefined) =>
  act(a, "post_reaction") + act(a, "comment") + act(a, "post") + act(a, "onsite_conversion.post_save");
const conversionsOf = (a: any[] | undefined) =>
  firstOf(a, ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"]) +
  firstOf(a, ["lead", "offsite_conversion.fb_pixel_lead", "onsite_conversion.lead_grouped"]);

// Campagnenaam → locatie ("HG – Kerstavond", "KBB: Herfst", …)
function locationFromName(name: string): string | null {
  const m = String(name ?? "").trim().match(/^(HG|KBB|HBVP|BB)(?=$|[\s\-–—:|_/])/i);
  if (m) return m[1].toLowerCase();
  const n = String(name ?? "").toLowerCase();
  if (n.includes("kabouterbos")) return "kbb";
  if (n.includes("heksenblotevoetenpad") || n.includes("blotevoetenpad")) return "hbvp";
  if (n.includes("betovering")) return "bb";
  return null;
}
const MEDIA: Record<string, string> = { VIDEO: "video", PHOTO: "photo", SHARE: "link", STATUS: "text" };

// ---------- Opbouw: campagnes, advertenties, posts ----------
async function syncStructure(acc: any, token: string, warn: string[]) {
  // pixel
  let hasPixel: boolean | null = null;
  try { hasPixel = (await graph(`${acc.id}/adspixels`, token, { fields: "id", limit: 1 })).data?.length > 0; }
  catch (e) { warn.push(`pixel: ${(e as Error).message}`); }

  const campaigns = await all(`${acc.id}/campaigns`, token, {
    fields: "id,name,objective,effective_status,start_time,stop_time", limit: 200
  });
  const ads = await all(`${acc.id}/ads`, token, {
    fields: "id,name,campaign_id,effective_status,created_time,creative{effective_object_story_id,effective_instagram_media_id,object_type,thumbnail_url,body,title}",
    limit: 200
  });

  const { data: pages } = await db.from("social_accounts").select("id,location_id,platform,external_id");
  const pageLoc = (storyId: string | null) => {
    const page = storyId?.split("_")[0];
    return (pages ?? []).find((p: any) => p.platform === "facebook" && p.external_id === page) ?? null;
  };

  // locatie per campagne
  const { data: known } = await db.from("ad_campaigns").select("id,location_id,location_source").eq("account_id", acc.id);
  const campRows = campaigns.map((c: any) => {
    const old = (known ?? []).find((k: any) => k.id === c.id);
    let location_id: string | null = null, location_source = "onbekend";
    if (old?.location_source === "handmatig") { location_id = old.location_id; location_source = "handmatig"; }
    else if (locationFromName(c.name)) { location_id = locationFromName(c.name); location_source = "naam"; }
    else {
      const counts: Record<string, number> = {};
      for (const a of ads.filter((a: any) => a.campaign_id === c.id)) {
        const loc = pageLoc(a.creative?.effective_object_story_id ?? null)?.location_id;
        if (loc) counts[loc] = (counts[loc] ?? 0) + 1;
      }
      const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      if (best) { location_id = best[0]; location_source = "pagina"; }
    }
    return { id: c.id, account_id: acc.id, name: c.name, objective: c.objective ?? null, status: c.effective_status ?? null,
      location_id, location_source, started_at: c.start_time ?? null, ended_at: c.stop_time ?? null,
      updated_at: new Date().toISOString() };
  });
  if (campRows.length) {
    const { error } = await db.from("ad_campaigns").upsert(campRows, { onConflict: "id" });
    if (error) throw error;
  }

  // posts koppelen: gepromote post of losse advertentiepost
  const storyIds = [...new Set(ads.map((a: any) => a.creative?.effective_object_story_id).filter(Boolean))];
  const igIds = [...new Set(ads.map((a: any) => a.creative?.effective_instagram_media_id).filter(Boolean))];
  const found: any[] = [];
  for (let i = 0; i < storyIds.length; i += 200) {
    const { data } = await db.from("posts").select("id,platform,external_id").eq("platform", "facebook").in("external_id", storyIds.slice(i, i + 200));
    found.push(...(data ?? []));
  }
  for (let i = 0; i < igIds.length; i += 200) {
    const { data } = await db.from("posts").select("id,platform,external_id").eq("platform", "instagram").in("external_id", igIds.slice(i, i + 200));
    found.push(...(data ?? []));
  }
  const postFor = (a: any) =>
    found.find((p) => p.platform === "instagram" && p.external_id === a.creative?.effective_instagram_media_id)?.id ??
    found.find((p) => p.platform === "facebook" && p.external_id === a.creative?.effective_object_story_id)?.id ?? null;

  // Losse advertentieposts (niet op de tijdlijn) als post bewaren.
  const dark: any[] = [];
  for (const a of ads) {
    const story = a.creative?.effective_object_story_id;
    if (!story || postFor(a)) continue;
    const page = pageLoc(story);
    if (!page) continue;
    dark.push({ ad: a, page });
  }
  for (const { ad, page } of dark) {
    const { data: row, error } = await db.from("posts").upsert({
      account_id: page.id, location_id: page.location_id, platform: "facebook", external_id: ad.creative.effective_object_story_id,
      published_at: ad.created_time, media_type: MEDIA[ad.creative.object_type] ?? "other",
      caption: ad.creative.body ?? ad.creative.title ?? ad.name ?? null,
      permalink: `https://www.facebook.com/${ad.creative.effective_object_story_id}`,
      thumbnail_url: ad.creative.thumbnail_url ?? null, source: "ads", is_ad: true, updated_at: new Date().toISOString()
    }, { onConflict: "account_id,external_id" }).select("id,platform,external_id").single();
    if (error) { warn.push(`advertentiepost ${ad.id}: ${error.message}`); continue; }
    found.push(row);
  }

  const adRows = ads.filter((a: any) => campRows.some((c) => c.id === a.campaign_id)).map((a: any) => ({
    id: a.id, campaign_id: a.campaign_id, account_id: acc.id, name: a.name ?? null, status: a.effective_status ?? null,
    story_id: a.creative?.effective_object_story_id ?? null, instagram_media_id: a.creative?.effective_instagram_media_id ?? null,
    post_id: postFor(a), created_time: a.created_time ?? null, updated_at: new Date().toISOString()
  }));
  if (adRows.length) {
    const { error } = await db.from("ad_ads").upsert(adRows, { onConflict: "id" });
    if (error) throw error;
  }

  // Cijfers van losse advertentieposts: totaal over de hele looptijd.
  const darkAds = dark.map((d) => d.ad.id);
  if (darkAds.length) {
    try {
      const life = await all(`${acc.id}/insights`, token, {
        level: "ad", date_preset: "maximum", fields: "ad_id,impressions,reach,actions", limit: 500,
        filtering: JSON.stringify([{ field: "ad.id", operator: "IN", value: darkAds }])
      });
      const today = isoDay(new Date());
      const perPost: Record<string, any> = {};
      for (const r of life) {
        const post = adRows.find((a) => a.id === r.ad_id)?.post_id;
        if (!post) continue;
        const t = perPost[post] ??= { post_id: post, captured_on: today, views: 0, reach: 0, likes: 0, comments: 0, shares: 0, saves: 0, total_interactions: 0 };
        t.views += int(r.impressions); t.reach += int(r.reach);
        t.likes += act(r.actions, "post_reaction"); t.comments += act(r.actions, "comment");
        t.shares += act(r.actions, "post"); t.saves += act(r.actions, "onsite_conversion.post_save");
        t.total_interactions += interactionsOf(r.actions);
      }
      if (Object.keys(perPost).length) await db.from("post_metrics").upsert(Object.values(perPost), { onConflict: "post_id,captured_on" });
    } catch (e) { warn.push(`cijfers advertentieposts: ${(e as Error).message}`); }
  }

  await db.from("ad_accounts").update({ has_pixel: hasPixel }).eq("id", acc.id);
  return { campaigns: campRows.length, ads: adRows.length, dark: dark.length };
}

// ---------- Dagcijfers ----------
async function syncInsights(acc: any, token: string, from: string, to: string) {
  let rows = 0;
  for (let start = new Date(from + "T00:00:00Z"); isoDay(start) <= to; start = addDays(start, 30)) {
    const end = isoDay(addDays(start, 29)) < to ? isoDay(addDays(start, 29)) : to;
    const data = await all(`${acc.id}/insights`, token, {
      level: "ad", time_increment: 1, breakdowns: "publisher_platform", limit: 500,
      time_range: JSON.stringify({ since: isoDay(start), until: end }),
      fields: "ad_id,campaign_id,spend,impressions,reach,inline_link_clicks,actions,cost_per_action_type"
    });
    const { data: knownAds } = await db.from("ad_ads").select("id").eq("account_id", acc.id);
    const ids = new Set((knownAds ?? []).map((a: any) => a.id));
    const out = data.filter((r: any) => ids.has(r.ad_id)).map((r: any) => ({
      ad_id: r.ad_id, day: r.date_start, platform: r.publisher_platform ?? "onbekend",
      campaign_id: r.campaign_id, account_id: acc.id,
      spend: Number(r.spend) || 0, impressions: int(r.impressions), reach: int(r.reach),
      link_clicks: int(r.inline_link_clicks), interactions: interactionsOf(r.actions), conversions: conversionsOf(r.actions),
      actions: r.actions ?? null, cost_per_action_type: r.cost_per_action_type ?? null
    }));
    for (let i = 0; i < out.length; i += 500) {
      const { error } = await db.from("ad_insights_daily").upsert(out.slice(i, i + 500), { onConflict: "ad_id,day,platform" });
      if (error) throw error;
    }
    rows += out.length;
  }
  return rows;
}

// ---------- Ingang ----------
const INTERNAL = "x-sync-internal";
async function allowed(req: Request) {
  if (req.headers.get(INTERNAL) === SERVICE_KEY) return "intern";
  const secret = req.headers.get("x-sync-secret");
  if (secret) {
    if (SYNC_SECRET && secret === SYNC_SECRET) return "cron";
    const { data: ok } = await db.rpc("meta_check_sync_secret", { p_secret: secret });
    return ok ? "cron" : null;
  }
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  if (!data.user) return null;
  const { data: p } = await db.from("profiles").select("role").eq("id", data.user.id).single();
  if (!p?.role) return null;
  const { data: r } = await db.from("rol_rechten").select("mag").eq("rol", p.role).eq("app", "marketing-beheer").maybeSingle();
  return r?.mag ? `beheerder ${data.user.email}` : null;
}

async function callSelf(payload: Record<string, unknown>) {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/meta-ads-sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}`, [INTERNAL]: SERVICE_KEY },
      body: JSON.stringify(payload)
    });
    const out = await res.json().catch(() => ({ error: `Functie gaf status ${res.status}` }));
    return res.ok ? out : { error: out.error ?? out.msg ?? `status ${res.status}` };
  } catch (e) { return { error: (e as Error).message }; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const who = await allowed(req);
  if (!who) return json({ error: "Geen toegang." }, 403);
  const body = await req.json().catch(() => ({}));

  const { data: token } = await db.rpc("meta_user_token");
  const { data: accounts } = await db.from("ad_accounts").select("*").eq("connected", true);

  // Deelopdracht voor één account
  if (who === "intern") {
    const acc = (accounts ?? []).find((a: any) => a.id === body.account);
    if (!acc || !token) return json({ error: "Account of sleutel ontbreekt." }, 404);
    const warn: string[] = [];
    try {
      if (body.part === "opbouw") return json({ ...(await syncStructure(acc, token, warn)), warnings: warn });
      return json({ rows: await syncInsights(acc, token, body.from, body.to) });
    } catch (e) { return json({ error: (e as Error).message, warnings: warn }); }
  }

  if (!token) return json({ status: "overgeslagen", reden: "Nog geen Meta-koppeling met advertentierechten." });
  if (!accounts?.length) return json({ status: "overgeslagen", reden: "Geen advertentieaccounts gevonden." });

  const days = Math.min(Math.max(Number(body.days) || 35, 1), 730);
  const today = isoDay(new Date());
  const { data: run } = await db.from("sync_runs").insert({ triggered_by: `${who} · advertenties` }).select("id").single();

  const details = await Promise.all(accounts.map(async (acc: any) => {
    const base = { kind: "advertenties", account: acc.id, name: acc.name };
    const structure = await callSelf({ account: acc.id, part: "opbouw" });
    if (structure.error) return { ...base, error: structure.error, warnings: structure.warnings ?? [] };
    // eerste keer: alles vanaf januari 2025, in blokken van 90 dagen
    const from = acc.last_synced_at ? isoDay(addDays(new Date(), -days)) : FIRST_DAY;
    const blocks: [string, string][] = [];
    for (let s = new Date(from + "T00:00:00Z"); isoDay(s) <= today; s = addDays(s, 90)) {
      const e = isoDay(addDays(s, 89));
      blocks.push([isoDay(s), e < today ? e : today]);
    }
    let rows = 0; const errors: string[] = [];
    for (let i = 0; i < blocks.length; i += 3) {
      const parts = await Promise.all(blocks.slice(i, i + 3).map(([f, t]) => callSelf({ account: acc.id, part: "cijfers", from: f, to: t })));
      for (const p of parts) { if (p.error) errors.push(p.error); else rows += p.rows ?? 0; }
    }
    if (!errors.length) await db.from("ad_accounts").update({ last_synced_at: new Date().toISOString() }).eq("id", acc.id);
    return { ...base, campaigns: structure.campaigns, ads: structure.ads, dark_posts: structure.dark, rows,
      warnings: structure.warnings ?? [], ...(errors.length ? { error: errors.slice(0, 3).join(" | ") } : {}) };
  }));

  const failed = details.filter((d: any) => d.error).length;
  const status = failed === 0 ? "ok" : failed < details.length ? "partial" : "error";
  await db.from("sync_runs").update({ finished_at: new Date().toISOString(), status, details }).eq("id", run?.id);
  return json({ status, accounts: details.length, details });
});
