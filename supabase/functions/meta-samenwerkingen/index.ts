// =====================================================================
// meta-samenwerkingen — Instagram-posts van een ander account waar wij medeauteur van zijn
// ---------------------------------------------------------------------
// POST /functions/v1/meta-samenwerkingen  met header x-sync-secret
//   {}                   alle samenwerkingen vanaf 2025; weergaven van reels van de laatste 60 dagen
//   { "alles": true }    ook weergaven van oudere reels die nog geen weergaven hebben
//   { "proef": true }    alleen ophalen, niets opslaan
// Schrijft uitsluitend naar collab_posts. Meta geeft voor posts van een ander account geen
// bereik, en weergaven alleen bij reels (via business_discovery). Wat Meta niet geeft, blijft leeg;
// eerder opgehaalde weergaven blijven dan staan.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const SINCE = "2025-01-01";
const DAY = 86400000;
// Eigen accounts die niet aan het dashboard gekoppeld zijn: tellen niet als samenwerking.
const OWN_UNLINKED = ["verbouwingdebetovering"];
const MAX_PAGES = 15;      // per account, 100 posts per pagina
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const int = (v: unknown) => (typeof v === "number" ? v : null);

async function graph(path: string, token: string, params: Record<string, string>) {
  const url = new URL(`https://graph.facebook.com/${GRAPH}/${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  // Token in de header, niet in het adres: dan kan het niet in een foutmelding belanden.
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(body.error?.message ?? `Graph-fout ${res.status}`);
  return body;
}

const typeOf = (m: any) => m.media_product_type === "REELS" ? "reel"
  : m.media_type === "CAROUSEL_ALBUM" ? "carousel" : m.media_type === "VIDEO" ? "video" : "photo";

async function collabsOf(acc: any, handles: Set<string>) {
  const rows: any[] = [];
  let after = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await graph(`${acc.external_id}/collaborative_media`, acc.access_token, {
      fields: "id,username,timestamp,caption,permalink,media_type,media_product_type,thumbnail_url,media_url,like_count,comments_count,saved_count,shares_count",
      limit: "100", ...(after ? { after } : {})
    });
    for (const m of body.data ?? []) {
      if (m.timestamp < SINCE) continue;
      rows.push({
        account_id: acc.account_id, location_id: acc.location_id, external_id: m.id, username: m.username ?? null,
        own: handles.has(m.username), published_at: m.timestamp, media_type: typeOf(m), caption: m.caption ?? null,
        permalink: m.permalink ?? null, thumbnail_url: m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : m.media_url) ?? null,
        likes: int(m.like_count), comments: int(m.comments_count), shares: int(m.shares_count), saves: int(m.saved_count),
        updated_at: new Date().toISOString()
      });
    }
    after = body.paging?.next ? body.paging.cursors?.after ?? "" : "";
    if (!after) break;
  }
  return rows;
}

// Weergaven van de gevraagde reels van één ander account: { mediaId: weergaven }.
async function viewsOf(username: string, wanted: any[], acc: any) {
  const ids = new Set(wanted.map((r) => r.external_id));
  const oldest = wanted.map((r) => r.published_at).sort()[0];
  const out: Record<string, number> = {};
  let after = "";
  for (let page = 0; page < MAX_PAGES && ids.size; page++) {
    const body = await graph(acc.external_id, acc.access_token, {
      fields: `business_discovery.username(${username}){media${after ? `.after(${after})` : ""}.limit(100){id,timestamp,view_count}}`
    });
    const media = body.business_discovery?.media;
    for (const m of media?.data ?? []) {
      if (!ids.delete(m.id)) continue;
      if (typeof m.view_count === "number") out[m.id] = m.view_count;
    }
    after = media?.paging?.cursors?.after ?? "";
    // Een vastgezette post kan bovenaan staan; daarom naar de laatste van de pagina kijken.
    const last = media?.data?.at(-1)?.timestamp;
    if (!after || !last || last < oldest) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Alleen POST." }, 405);
  const secret = req.headers.get("x-sync-secret");
  const { data: ok } = secret ? await db.rpc("meta_check_sync_secret", { p_secret: secret }) : { data: false };
  if (!ok) return json({ error: "Geen toegang." }, 403);
  const body = await req.json().catch(() => ({}));

  const [{ data: accounts, error }, { data: named, error: nErr }, { data: known, error: kErr }] = await Promise.all([
    db.rpc("meta_accounts_for_sync"),
    db.from("social_accounts").select("handle").eq("platform", "instagram"),
    db.from("collab_posts").select("external_id").not("views", "is", null)
  ]);
  const fail = error ?? nErr ?? kErr;
  if (fail) return json({ error: fail.message }, 500);
  const handles = new Set<string>([...OWN_UNLINKED, ...(named ?? []).map((a: any) => a.handle).filter(Boolean)]);
  const insta = (accounts ?? []).filter((a: any) => a.platform === "instagram");
  const errors: string[] = [];

  const rows = (await Promise.all(insta.map((acc: any) => collabsOf(acc, handles)
    .catch((e) => { errors.push(`${acc.location_id}: ${e.message}`); return []; })))).flat();

  // Weergaven: alleen reels van anderen; recente steeds opnieuw, oudere alleen op verzoek.
  const recent = new Date(Date.now() - 60 * DAY).toISOString();
  const have = new Set((known ?? []).map((r: any) => r.external_id));
  const reels = rows.filter((r) => !r.own && r.username && r.media_type === "reel" &&
    (r.published_at >= recent || (body.alles === true && !have.has(r.external_id))));
  const users = [...new Set(reels.map((r) => r.username))];
  const views: Record<string, number> = {};
  const todo = [...users];
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let u = todo.shift(); u; u = todo.shift()) {
      const mine = reels.filter((r) => r.username === u);
      const acc = insta.find((a: any) => a.account_id === mine[0].account_id);
      try { Object.assign(views, await viewsOf(u, mine, acc)); }
      catch (e) { errors.push(`weergaven ${u}: ${(e as Error).message}`); }
    }
  }));

  // Twee groepen: zonder weergaven gaat die kolom niet mee, zodat een oud getal blijft staan.
  const withViews = rows.filter((r) => r.external_id in views).map((r) => ({ ...r, views: views[r.external_id] }));
  const without = rows.filter((r) => !(r.external_id in views));
  if (body.proef !== true) for (const group of [withViews, without]) {
    if (!group.length) continue;
    const { error: uErr } = await db.from("collab_posts").upsert(group, { onConflict: "account_id,external_id" });
    if (uErr) errors.push(`opslaan: ${uErr.message}`);
  }
  return json({ proef: body.proef === true, posts: rows.length, eigen: rows.filter((r) => r.own).length,
    reels_gevraagd: reels.length, met_weergaven: withViews.length,
    zonder_weergaven: reels.filter((r) => !(r.external_id in views)).map((r) => `${r.username} ${r.published_at.slice(0, 10)}`), errors }, errors.length ? 207 : 200);
});
