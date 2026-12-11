// =====================================================================
// meta-ads-sync — haalt de advertentiecijfers op bij Meta, via een wachtrij
// ---------------------------------------------------------------------
// Aanroepen:
//   { "days": 35 }     nachtelijke cron (x-sync-secret) of "Nu ophalen" in Beheer:
//                      zet taken klaar (ad_sync_enqueue) en doet meteen een stap.
//   { "mode": "stap" } elke minuut via cron zolang er taken klaarstaan.
// Taken (tabel ad_sync_jobs), per advertentieaccount hooguit één tegelijk:
//   opbouw   pixel, campagnes (locatie uit de naam: "HG – …", "KBB – …", "BB – …",
//            "HBVP – …", anders de pagina van de gepromote post; met de hand
//            gekozen blijft staan), advertenties en hun post. Een account zonder
//            campagnes wordt voortaan overgeslagen.
//   cijfers  één call per account: /act_x/insights met level=ad, time_increment=1,
//            uitgesplitst naar platform, met paginering. De historie (vanaf
//            januari 2025) in taken van één maand; 's nachts de laatste 35 dagen.
// Limieten: na elke call worden X-Business-Use-Case-Usage, X-Ad-Account-Usage,
// X-FB-Ads-Insights-Throttle en X-App-Usage gelezen. Bij een limiet wacht de
// functie kort, of zet de taak opzij tot Meta weer ruimte geeft. De taak
// onthoudt de pagina waar hij was en gaat daar later verder.
// De sleutel komt uit private.meta_user_tokens (nooit in de browser).
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SYNC_SECRET = Deno.env.get("SYNC_SECRET") ?? "";
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const int = (v: unknown) => Math.round(Number(v) || 0);
const now = () => new Date().toISOString();

// ---------- Graph met limietbewaking ----------
class Limit extends Error {
  constructor(public waitSec: number, msg: string) { super(msg); }
}
class TooMuchData extends Error {}

const LIMIT_CODES = new Set([4, 17, 32, 613, 80000, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80009, 80014]);
const parse = (h: string | null) => { try { return h ? JSON.parse(h) : null; } catch { return null; } };

// Hoe vol zit de emmer (0–100) en hoe lang moet er gewacht worden (seconden)?
function usage(res: Response) {
  let pct = 0, wait = 0;
  const acc = parse(res.headers.get("x-ad-account-usage"));
  if (acc) {
    pct = Math.max(pct, Number(acc.acc_id_util_pct) || 0);
    if ((Number(acc.acc_id_util_pct) || 0) >= 100) wait = Math.max(wait, Number(acc.reset_time_duration) || 60);
  }
  const buc = parse(res.headers.get("x-business-use-case-usage"));
  for (const list of Object.values(buc ?? {}) as any[]) {
    for (const u of Array.isArray(list) ? list : []) {
      pct = Math.max(pct, Number(u.call_count) || 0, Number(u.total_cputime) || 0, Number(u.total_time) || 0);
      wait = Math.max(wait, (Number(u.estimated_time_to_regain_access) || 0) * 60);
    }
  }
  const ins = parse(res.headers.get("x-fb-ads-insights-throttle"));
  if (ins) pct = Math.max(pct, Number(ins.app_id_util_pct) || 0, Number(ins.acc_id_util_pct) || 0);
  const app = parse(res.headers.get("x-app-usage"));
  if (app) pct = Math.max(pct, Number(app.call_count) || 0, Number(app.total_cputime) || 0, Number(app.total_time) || 0);
  return { pct, wait };
}

type Params = Record<string, string | number>;
let deadline = 0;   // tijdstip (ms) waarop deze aanroep moet stoppen
let lastUsage = 0;  // hoogste percentage dat Meta in deze aanroep meldde

async function graph(path: string, token: string, params: Params = {}) {
  const url = new URL(`https://graph.facebook.com/${GRAPH}/${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  url.searchParams.set("access_token", token);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    const body = await res.json().catch(() => ({}));
    const u = usage(res);
    lastUsage = Math.max(lastUsage, u.pct);
    const err = body.error;
    if (err) {
      const code = Number(err.code), sub = Number(err.error_subcode);
      if (LIMIT_CODES.has(code) || sub === 2446079 || sub === 1504022 || /limit|too many calls/i.test(err.message ?? "")) {
        const wait = Math.max(u.wait, 60);
        // kort wachten als dat binnen de tijd past, anders de taak opzij zetten
        if (wait <= 20 && attempt < 2 && Date.now() + wait * 1000 < deadline) { await sleep(wait * 1000); continue; }
        throw new Limit(Math.max(wait, 300), `Meta-limiet (${code}${sub ? "/" + sub : ""}): ${err.message}`);
      }
      if (code === 1 || sub === 1487534 || /reduce the amount of data/i.test(err.message ?? "")) throw new TooMuchData(err.message);
      if ((code === 2 || res.status >= 500) && attempt < 2) { await sleep(3000); continue; }
      throw new Error(err.message ?? `Graph-fout ${res.status}`);
    }
    if (!res.ok) throw new Error(`Graph-fout ${res.status}`);
    // Bijna vol: rustig aan, of stoppen tot Meta weer ruimte geeft.
    if (u.wait > 0) throw new Limit(u.wait, `Meta vraagt ${Math.ceil(u.wait / 60)} min te wachten`);
    if (u.pct >= 90) throw new Limit(120, `Meta-gebruik op ${u.pct}%`);
    if (u.pct >= 75 && Date.now() + 10000 < deadline) await sleep(10000);
    return body;
  }
}
async function all(path: string, token: string, params: Params) {
  const rows: any[] = [];
  let after = "";
  do {
    const page = await graph(path, token, after ? { ...params, after } : params);
    rows.push(...(page.data ?? []));
    after = page.paging?.next ? page.paging?.cursors?.after ?? "" : "";
  } while (after);
  return rows;
}

// ---------- Rekenregels ----------
const act = (list: any[] | undefined, type: string) => Number(list?.find((a) => a.action_type === type)?.value ?? 0);
const firstOf = (list: any[] | undefined, types: string[]) => Math.max(0, ...types.map((t) => act(list, t)));
const interactionsOf = (a: any[] | undefined) =>
  act(a, "post_reaction") + act(a, "comment") + act(a, "post") + act(a, "onsite_conversion.post_save");
// Conversies via de pixel: aankopen (tickets) en leads. Meta meldt dezelfde aankoop
// onder meerdere namen, dus per soort het hoogste getal.
const PURCHASE = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase", "onsite_web_purchase"];
const LEAD = ["lead", "offsite_conversion.fb_pixel_lead", "onsite_conversion.lead_grouped", "onsite_web_lead"];
const conversionsOf = (a: any[] | undefined) => firstOf(a, PURCHASE) + firstOf(a, LEAD);
const conversionValueOf = (v: any[] | undefined) => firstOf(v, PURCHASE);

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

// ---------- Taak: opbouw ----------
async function syncStructure(acc: any, token: string) {
  const warn: string[] = [];
  const campaigns = await all(`${acc.id}/campaigns`, token, {
    fields: "id,name,objective,effective_status,start_time,stop_time", limit: 200
  });
  if (!campaigns.length) {
    // Geen campagnes (bijv. een persoonlijk account): voortaan overslaan.
    await db.from("ad_accounts").update({ has_campaigns: false, has_pixel: false }).eq("id", acc.id);
    await db.from("ad_sync_jobs").delete().eq("account_id", acc.id).eq("kind", "cijfers").in("status", ["pending", "error"]);
    return { campaigns: 0, ads: 0, dark: 0, warn };
  }

  let hasPixel: boolean | null = null;
  try { hasPixel = (await graph(`${acc.id}/adspixels`, token, { fields: "id", limit: 1 })).data?.length > 0; }
  catch (e) { if (e instanceof Limit) throw e; warn.push(`pixel: ${(e as Error).message}`); }

  const ads = await all(`${acc.id}/ads`, token, {
    fields: "id,name,campaign_id,effective_status,created_time,creative{effective_object_story_id,effective_instagram_media_id,object_type,thumbnail_url,body,title}",
    limit: 200
  });

  const { data: pages } = await db.from("social_accounts").select("id,location_id,platform,external_id");
  const pageLoc = (storyId: string | null) => {
    const page = storyId?.split("_")[0];
    return (pages ?? []).find((p: any) => p.platform === "facebook" && p.external_id === page) ?? null;
  };

  // Terugval voor een account zonder locatie: naam, anders de pagina van de gepromote post.
  // Heeft het account een locatie (ad_accounts.location_id), dan zet de database-trigger
  // ad_campaign_manual die erop; een met de hand gekozen locatie blijft staan.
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
      location_id, location_source, started_at: c.start_time ?? null, ended_at: c.stop_time ?? null, updated_at: now() };
  });
  const { error: cErr } = await db.from("ad_campaigns").upsert(campRows, { onConflict: "id" });
  if (cErr) throw cErr;

  // Posts koppelen: gepromote post (op de tijdlijn) of een losse advertentiepost.
  const storyIds = [...new Set(ads.map((a: any) => a.creative?.effective_object_story_id).filter(Boolean))] as string[];
  const igIds = [...new Set(ads.map((a: any) => a.creative?.effective_instagram_media_id).filter(Boolean))] as string[];
  const found: any[] = [];
  for (let i = 0; i < storyIds.length; i += 200) {
    const { data } = await db.from("posts").select("id,platform,external_id,source").eq("platform", "facebook").in("external_id", storyIds.slice(i, i + 200));
    found.push(...(data ?? []));
  }
  for (let i = 0; i < igIds.length; i += 200) {
    const { data } = await db.from("posts").select("id,platform,external_id,source").eq("platform", "instagram").in("external_id", igIds.slice(i, i + 200));
    found.push(...(data ?? []));
  }
  const organic = (a: any) =>
    found.find((p) => p.source !== "ads" && p.platform === "instagram" && p.external_id === a.creative?.effective_instagram_media_id) ??
    found.find((p) => p.source !== "ads" && p.platform === "facebook" && p.external_id === a.creative?.effective_object_story_id);

  // Losse advertentieposts in één keer bewaren.
  const darkByStory = new Map<string, any>();
  for (const a of ads) {
    const story = a.creative?.effective_object_story_id;
    if (!story || organic(a) || darkByStory.has(story)) continue;
    const page = pageLoc(story);
    if (!page) continue;
    darkByStory.set(story, {
      account_id: page.id, location_id: page.location_id, platform: "facebook", external_id: story,
      published_at: a.created_time, media_type: MEDIA[a.creative.object_type] ?? "other",
      caption: a.creative.body ?? a.creative.title ?? a.name ?? null,
      permalink: `https://www.facebook.com/${story}`, thumbnail_url: a.creative.thumbnail_url ?? null,
      source: "ads", is_ad: true, updated_at: now()
    });
  }
  const dark = [...darkByStory.values()];
  for (let i = 0; i < dark.length; i += 200) {
    const { data, error } = await db.from("posts").upsert(dark.slice(i, i + 200), { onConflict: "account_id,external_id" })
      .select("id,platform,external_id,source");
    if (error) { warn.push(`advertentieposts: ${error.message}`); continue; }
    found.push(...(data ?? []));
  }
  const postFor = (a: any) => organic(a)?.id ??
    found.find((p) => p.platform === "facebook" && p.external_id === a.creative?.effective_object_story_id)?.id ?? null;

  const adRows = ads.filter((a: any) => campRows.some((c) => c.id === a.campaign_id)).map((a: any) => ({
    id: a.id, campaign_id: a.campaign_id, account_id: acc.id, name: a.name ?? null, status: a.effective_status ?? null,
    story_id: a.creative?.effective_object_story_id ?? null, instagram_media_id: a.creative?.effective_instagram_media_id ?? null,
    post_id: postFor(a), created_time: a.created_time ?? null, updated_at: now()
  }));
  for (let i = 0; i < adRows.length; i += 500) {
    const { error } = await db.from("ad_ads").upsert(adRows.slice(i, i + 500), { onConflict: "id" });
    if (error) throw error;
  }

  // Cijfers van losse advertentieposts (hele looptijd), per 100 advertenties.
  const darkPostIds = new Set(found.filter((p) => p.source === "ads").map((p) => p.id));
  const darkAds = adRows.filter((a) => a.post_id && darkPostIds.has(a.post_id));
  const perPost: Record<string, any> = {};
  const today = isoDay(new Date());
  try {
    for (let i = 0; i < darkAds.length; i += 100) {
      const life = await all(`${acc.id}/insights`, token, {
        level: "ad", date_preset: "maximum", fields: "ad_id,impressions,reach,actions", limit: 500,
        filtering: JSON.stringify([{ field: "ad.id", operator: "IN", value: darkAds.slice(i, i + 100).map((a) => a.id) }])
      });
      for (const r of life) {
        const post = darkAds.find((a) => a.id === r.ad_id)?.post_id;
        if (!post) continue;
        const t = perPost[post] ??= { post_id: post, captured_on: today, views: 0, reach: 0, likes: 0, comments: 0, shares: 0, saves: 0, total_interactions: 0 };
        t.views += int(r.impressions); t.reach += int(r.reach);
        t.likes += act(r.actions, "post_reaction"); t.comments += act(r.actions, "comment");
        t.shares += act(r.actions, "post"); t.saves += act(r.actions, "onsite_conversion.post_save");
        t.total_interactions += interactionsOf(r.actions);
      }
    }
  } catch (e) { if (e instanceof Limit) throw e; warn.push(`cijfers advertentieposts: ${(e as Error).message}`); }
  if (Object.keys(perPost).length) await db.from("post_metrics").upsert(Object.values(perPost), { onConflict: "post_id,captured_on" });

  await db.from("ad_accounts").update({ has_pixel: hasPixel, has_campaigns: true }).eq("id", acc.id);
  return { campaigns: campRows.length, ads: adRows.length, dark: dark.length, warn };
}

// ---------- Taak: dagcijfers ----------
// Pagina voor pagina; na elke pagina wordt de cursor bewaard. Advertenties of
// campagnes die de opbouw niet kende (gearchiveerd), worden kort aangemaakt.
async function syncInsights(acc: any, token: string, job: any) {
  const { data: knownAds } = await db.from("ad_ads").select("id").eq("account_id", acc.id);
  const { data: knownCamps } = await db.from("ad_campaigns").select("id").eq("account_id", acc.id);
  const ads = new Set((knownAds ?? []).map((a: any) => a.id));
  const camps = new Set((knownCamps ?? []).map((c: any) => c.id));
  let after: string = job.after_cursor ?? "";
  let rows = job.rows ?? 0;
  const params: Params = {
    level: "ad", time_increment: 1, breakdowns: "publisher_platform", limit: 500, use_unified_attribution_setting: "true",
    time_range: JSON.stringify({ since: job.period_start, until: job.period_end }),
    fields: "ad_id,ad_name,campaign_id,campaign_name,spend,impressions,reach,inline_link_clicks,actions,action_values,cost_per_action_type"
  };
  while (true) {
    if (Date.now() > deadline) return { rows, done: false };
    const page = await graph(`${acc.id}/insights`, token, after ? { ...params, after } : params);
    const data = page.data ?? [];

    const newCamps = [...new Map(data.filter((r: any) => !camps.has(r.campaign_id))
      .map((r: any) => [r.campaign_id, { id: r.campaign_id, account_id: acc.id, name: r.campaign_name ?? null,
        location_id: locationFromName(r.campaign_name), location_source: locationFromName(r.campaign_name) ? "naam" : "onbekend",
        status: "ARCHIVED", updated_at: now() }])).values()];
    if (newCamps.length) {
      const { error } = await db.from("ad_campaigns").upsert(newCamps, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw error;
      newCamps.forEach((c: any) => camps.add(c.id));
    }
    const newAds = [...new Map(data.filter((r: any) => !ads.has(r.ad_id))
      .map((r: any) => [r.ad_id, { id: r.ad_id, campaign_id: r.campaign_id, account_id: acc.id, name: r.ad_name ?? null, status: "ARCHIVED", updated_at: now() }])).values()];
    if (newAds.length) {
      const { error } = await db.from("ad_ads").upsert(newAds, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw error;
      newAds.forEach((a: any) => ads.add(a.id));
    }

    const out = data.map((r: any) => ({
      ad_id: r.ad_id, day: r.date_start, platform: r.publisher_platform ?? "onbekend",
      campaign_id: r.campaign_id, account_id: acc.id,
      spend: Number(r.spend) || 0, impressions: int(r.impressions), reach: int(r.reach),
      link_clicks: int(r.inline_link_clicks), interactions: interactionsOf(r.actions),
      conversions: conversionsOf(r.actions), conversion_value: conversionValueOf(r.action_values),
      actions: r.actions ?? null, action_values: r.action_values ?? null, cost_per_action_type: r.cost_per_action_type ?? null
    }));
    if (out.length) {
      const { error } = await db.from("ad_insights_daily").upsert(out, { onConflict: "ad_id,day,platform" });
      if (error) throw error;
    }
    rows += out.length;
    after = page.paging?.next ? page.paging?.cursors?.after ?? "" : "";
    await db.from("ad_sync_jobs").update({ after_cursor: after || null, rows, updated_at: now() }).eq("id", job.id);
    if (!after) return { rows, done: true };
  }
}

// ---------- Eén taak uitvoeren ----------
async function runJob(job: any, acc: any, token: string) {
  const base = { job: job.id, account: acc.name ?? acc.id, kind: job.kind, period: job.period_start ? `${job.period_start} – ${job.period_end}` : undefined };
  try {
    if (job.kind === "opbouw") {
      const r = await syncStructure(acc, token);
      await db.from("ad_sync_jobs").update({ status: "done", after_cursor: null, last_error: r.warn.join(" | ").slice(0, 500) || null, updated_at: now() }).eq("id", job.id);
      if (!r.campaigns) await db.from("ad_accounts").update({ last_synced_at: now() }).eq("id", acc.id);
      return { ...base, campaigns: r.campaigns, ads: r.ads, dark_posts: r.dark, warnings: r.warn };
    }
    const r = await syncInsights(acc, token, job);
    await db.from("ad_sync_jobs").update(r.done
      ? { status: "done", after_cursor: null, rows: r.rows, last_error: null, updated_at: now() }
      : { status: "pending", attempts: Math.max(0, job.attempts - 1), rows: r.rows, updated_at: now() }).eq("id", job.id);
    if (r.done) await db.rpc("ad_sync_progress", { p_account: acc.id });
    return { ...base, rows: r.rows, ...(r.done ? {} : { verder: "volgende minuut" }) };
  } catch (e) {
    if (e instanceof Limit) {
      const until = new Date(Date.now() + e.waitSec * 1000).toISOString();
      await db.from("ad_accounts").update({ wait_until: until }).eq("id", acc.id);
      await db.from("ad_sync_jobs").update({ status: "pending", attempts: Math.max(0, job.attempts - 1), not_before: until,
        last_error: e.message.slice(0, 500), updated_at: now() }).eq("id", job.id);
      return { ...base, wacht_tot: until, reden: e.message };
    }
    if (e instanceof TooMuchData && job.kind === "cijfers" && job.period_start < job.period_end) {
      // Te veel gegevens in één keer: de periode in tweeën knippen.
      const s = new Date(job.period_start + "T00:00:00Z"), t = new Date(job.period_end + "T00:00:00Z");
      const mid = isoDay(addDays(s, Math.floor((t.getTime() - s.getTime()) / 86400000 / 2)));
      await db.from("ad_sync_jobs").update({ period_end: mid, after_cursor: null, status: "pending", attempts: 0, updated_at: now() }).eq("id", job.id);
      await db.from("ad_sync_jobs").insert({ account_id: job.account_id, kind: "cijfers", period_start: isoDay(addDays(new Date(mid + "T00:00:00Z"), 1)), period_end: job.period_end });
      return { ...base, gesplitst: mid };
    }
    const msg = (e as Error).message ?? String(e);
    await db.from("ad_sync_jobs").update({ status: job.attempts >= 5 ? "error" : "pending",
      not_before: new Date(Date.now() + 120000).toISOString(), last_error: msg.slice(0, 500), updated_at: now() }).eq("id", job.id);
    return { ...base, error: msg };
  }
}

async function step(token: string, budgetMs: number) {
  deadline = Date.now() + budgetMs;
  const { data: accounts } = await db.from("ad_accounts").select("*").eq("connected", true);
  // Ronde na ronde (per account één taak tegelijk), zolang er tijd is en Meta ruimte geeft.
  const results: any[] = [];
  while (Date.now() < deadline - 30000 && lastUsage < 50) {
    const { data: jobs, error } = await db.rpc("ad_sync_claim", { n: 6 });
    if (error) throw error;
    if (!jobs?.length) break;
    results.push(...await Promise.all(jobs.map((job: any) => {
      const acc = (accounts ?? []).find((a: any) => a.id === job.account_id);
      return runJob(job, acc, token);
    })));
  }
  await db.rpc("ad_sync_close_runs");
  const { count } = await db.from("ad_sync_jobs").select("id", { count: "exact", head: true }).in("status", ["pending", "running"]).lt("attempts", 6);
  return { results, open: count ?? 0, usage: lastUsage };
}

// ---------- Ingang ----------
async function allowed(req: Request) {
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const who = await allowed(req);
  if (!who) return json({ error: "Geen toegang." }, 403);
  const body = await req.json().catch(() => ({}));

  const { data: token } = await db.rpc("meta_user_token");
  if (!token) return json({ status: "overgeslagen", reden: "Nog geen Meta-koppeling met advertentierechten." });

  try {
    if (body.mode === "stap") return json(await step(token, 110000));

    const days = Math.min(Math.max(Number(body.days) || 35, 1), 730);
    // Een ronde die al uren openstaat, is vastgelopen.
    await db.from("sync_runs").update({ status: "error" }).eq("status", "running").like("triggered_by", "%advertenties")
      .lt("started_at", new Date(Date.now() - 6 * 3600000).toISOString());
    const { data: open } = await db.from("sync_runs").select("id").eq("status", "running").like("triggered_by", "%advertenties").limit(1);
    // finished_at wordt meteen gezet (zodat meta-sync de ronde niet als afgebroken ziet);
    // status 'running' tot de wachtrij leeg is.
    if (!open?.length) await db.from("sync_runs").insert({ triggered_by: `${who} · advertenties`, status: "running", finished_at: now() });
    const { data: queued, error } = await db.rpc("ad_sync_enqueue", { p_days: days });
    if (error) throw error;
    const s = await step(token, who === "cron" ? 110000 : 50000);
    const failed = s.results.filter((r: any) => r.error).length;
    return json({ status: failed ? "partial" : "ok", queued, ...s });
  } catch (e) {
    return json({ status: "error", error: (e as Error).message }, 500);
  }
});
