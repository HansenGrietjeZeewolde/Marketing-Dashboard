// =====================================================================
// team-beheer — mensen en rollen beheren vanuit het Beheer-scherm
// ---------------------------------------------------------------------
// Alleen beheer:
//   uitnodigen   { naam, email, rol, locaties }  account maken + link
//   link         { id }                          nieuwe link om een wachtwoord te kiezen
//   persoon      { id, naam, rol, locaties }     aanpassen
//   verwijderen  { id }
//   rol          { rol?, naam, schermen }        rol toevoegen (zonder rol) of aanpassen
//   rol-weg      { rol }
// Zonder inloggen:
//   inwisselen   { token, wachtwoord }           wachtwoord kiezen met een link
// Er gaat geen mail uit: de beheerder stuurt de link zelf door. Een link is 7 dagen geldig, werkt
// één keer, en in de database staat alleen de hash ervan.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const BEHEER = ["admin", "beheer"];
const SCHERMEN = ["data", "posts", "tijdlijn", "regelboek", "advertenties", "mini"];
const DAGEN = 7;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
class Fout extends Error { constructor(m: string, public status = 400) { super(m); } }
const ok = <T>(r: { data: T; error: any }) => { if (r.error) throw new Error(r.error.message); return r.data; };

const hashVan = async (t: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function beheerder(req: Request): Promise<string> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data } = token ? await db.auth.getUser(token) : { data: { user: null } } as any;
  if (!data?.user) throw new Fout("Log opnieuw in.", 401);
  const p = ok(await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle()) as any;
  const r = p && ok(await db.from("rol_rechten").select("mag").eq("rol", p.role).eq("app", "marketing-beheer").maybeSingle()) as any;
  if (!r?.mag) throw new Fout("Alleen beheer kan mensen en rollen aanpassen.", 403);
  return data.user.id;
}

async function maakLink(id: string, door: string) {
  const token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const verloopt_op = new Date(Date.now() + DAGEN * 86400000).toISOString();
  ok(await db.from("toegang_links").upsert({ user_id: id, hash: await hashVan(token), verloopt_op, gebruikt_op: null, gemaakt_door: door, created_at: new Date().toISOString() }));
  return { token, verloopt_op };
}

async function geldigeRol(v: unknown) {
  const r = ok(await db.from("rollen").select("rol").eq("rol", String(v ?? "")).maybeSingle()) as any;
  if (!r) throw new Fout("Kies een rol uit de lijst.");
  return r.rol as string;
}
async function geldigeLocaties(v: unknown, rol: string) {
  const alle = (ok(await db.from("locations").select("id")) as any[]).map((l) => l.id);
  if (BEHEER.includes(rol)) return alle;   // beheer ziet altijd alles
  const kies = Array.isArray(v) ? alle.filter((id) => v.includes(id)) : [];
  if (!kies.length) throw new Fout("Kies minstens één locatie.");
  return kies;
}
async function zetLocaties(id: string, locaties: string[]) {
  ok(await db.from("location_members").upsert(locaties.map((l) => ({ user_id: id, location_id: l })), { onConflict: "user_id,location_id", ignoreDuplicates: true }));
  ok(await db.from("location_members").delete().eq("user_id", id).not("location_id", "in", `(${locaties.join(",")})`));
}
async function persoon(id: unknown) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id ?? ""))) throw new Fout("Deze persoon bestaat niet.", 404);
  const p = ok(await db.from("profiles").select("id,email,full_name,role").eq("id", String(id)).maybeSingle()) as any;
  if (!p) throw new Fout("Deze persoon bestaat niet meer.", 404);
  return p;
}
// Iemand die beheer kwijtraakt: nooit jezelf en nooit de laatste.
async function magBeheerKwijt(p: any, ik: string, wat: string) {
  if (p.id === ik) throw new Fout(`Je kunt jezelf niet ${wat}. Vraag dat aan een andere beheerder.`);
  if (!BEHEER.includes(p.role)) return;
  const rest = ok(await db.from("profiles").select("id").in("role", BEHEER).neq("id", p.id)) as any[];
  if (!rest.length) throw new Fout("Dit is de laatste beheerder. Maak eerst iemand anders beheerder.");
}
const naamVan = (v: unknown) => {
  const n = String(v ?? "").replace(/\s+/g, " ").trim();
  if (n.length < 2 || n.length > 120) throw new Fout("Vul een naam in.");
  return n;
};

const ACTIES: Record<string, (b: any, ik: string) => Promise<unknown>> = {
  async uitnodigen(b, ik) {
    const naam = naamVan(b.naam), email = String(b.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Fout("Dit e-mailadres klopt niet.");
    const rol = await geldigeRol(b.rol), locaties = await geldigeLocaties(b.locaties, rol);
    const al = ok(await db.from("profiles").select("id").eq("email", email).maybeSingle());
    if (al) throw new Fout("Deze persoon staat al in de lijst. Maak daar een nieuwe link.", 409);
    const { data, error } = await db.auth.admin.createUser({ email, user_metadata: { full_name: naam } });
    if (error || !data.user) throw new Fout(error?.message ?? "Uitnodigen lukte niet.");
    const id = data.user.id;
    try {
      ok(await db.from("profiles").upsert({ id, email, full_name: naam, role: rol }, { onConflict: "id" }));
      await zetLocaties(id, locaties);
      return { id, naam, ...(await maakLink(id, ik)) };
    } catch (e) { await db.auth.admin.deleteUser(id); throw e; }   // geen half account achterlaten
  },
  async link(b, ik) {
    const p = await persoon(b.id);
    return { id: p.id, ...(await maakLink(p.id, ik)) };
  },
  async persoon(b, ik) {
    const p = await persoon(b.id), naam = naamVan(b.naam), rol = await geldigeRol(b.rol);
    if (BEHEER.includes(p.role) && !BEHEER.includes(rol)) await magBeheerKwijt(p, ik, "beheer afnemen");
    const locaties = await geldigeLocaties(b.locaties, rol);
    ok(await db.from("profiles").update({ full_name: naam, role: rol }).eq("id", p.id));
    await zetLocaties(p.id, locaties);
    return { ok: true };
  },
  async verwijderen(b, ik) {
    const p = await persoon(b.id);
    await magBeheerKwijt(p, ik, "verwijderen");
    const { error } = await db.auth.admin.deleteUser(p.id);   // profiel, locaties en links gaan mee
    if (error) throw new Error(error.message);
    return { ok: true };
  },
  async rol(b) {
    const naam = String(b.naam ?? "").replace(/\s+/g, " ").trim();
    if (naam.length < 2 || naam.length > 40) throw new Fout("Vul een naam in van 2 tot 40 tekens.");
    const schermen = SCHERMEN.filter((s) => s === "data" || (Array.isArray(b.schermen) && b.schermen.includes(s)));
    const alle = ok(await db.from("rollen").select("rol,naam")) as any[];
    if (alle.some((r) => r.rol !== b.rol && r.naam.toLowerCase() === naam.toLowerCase())) throw new Fout("Er is al een rol met deze naam.");
    if (b.rol) {
      if (BEHEER.includes(b.rol)) throw new Fout("De rol Beheer kun je niet aanpassen.");
      const rol = await geldigeRol(b.rol);
      ok(await db.from("rollen").update({ naam, schermen }).eq("rol", rol));
      return { rol };
    }
    const basis = naam.normalize("NFD").toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-+|-+$/g, "") || "rol";
    const bezet = new Set([...alle.map((r) => r.rol), ...BEHEER]);
    let rol = basis;
    for (let i = 0; bezet.has(rol); i++) rol = `${basis}-${String.fromCharCode(97 + (i % 26))}${i > 25 ? i : ""}`.replace(/\d/g, "x");
    ok(await db.from("rollen").insert({ rol, naam, schermen }));
    ok(await db.from("rol_rechten").upsert({ rol, app: "marketing", mag: true }));
    return { rol };
  },
  async "rol-weg"(b) {
    const r = ok(await db.from("rollen").select("rol,vast").eq("rol", String(b.rol ?? "")).maybeSingle()) as any;
    if (!r) throw new Fout("Deze rol bestaat niet meer.", 404);
    if (r.vast) throw new Fout("Dit is een vaste rol. Die kun je niet verwijderen.");
    const met = ok(await db.from("profiles").select("id").eq("role", r.rol)) as any[];
    if (met.length) throw new Fout(`${met.length === 1 ? "Eén persoon heeft" : `${met.length} mensen hebben`} deze rol nog. Geef die eerst een andere rol.`);
    ok(await db.from("rol_rechten").delete().eq("rol", r.rol));
    ok(await db.from("rollen").delete().eq("rol", r.rol));
    return { ok: true };
  }
};

async function inwisselen(b: any) {
  const wachtwoord = String(b.wachtwoord ?? "");
  if (wachtwoord.length < 8) throw new Fout("Kies een wachtwoord van minstens 8 tekens.");
  if (new TextEncoder().encode(wachtwoord).length > 72) throw new Fout("Dit wachtwoord is te lang.");
  const hash = await hashVan(String(b.token ?? ""));
  // In één keer claimen: twee tegelijk kan niet.
  const l = ok(await db.from("toegang_links").update({ gebruikt_op: new Date().toISOString() })
    .eq("hash", hash).is("gebruikt_op", null).gt("verloopt_op", new Date().toISOString()).select("user_id").maybeSingle()) as any;
  if (!l) throw new Fout("Deze link is al gebruikt of verlopen. Vraag een beheerder om een nieuwe link.", 410);
  const { data, error } = await db.auth.admin.updateUserById(l.user_id, { password: wachtwoord, email_confirm: true });
  if (error || !data.user) {
    await db.from("toegang_links").update({ gebruikt_op: null }).eq("hash", hash);   // link blijft bruikbaar
    throw new Fout(/password/i.test(error?.message ?? "") ? "Dit wachtwoord is te zwak. Kies een ander wachtwoord." : "Opslaan lukte niet. Probeer het nog eens.");
  }
  return { email: data.user.email };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Alleen POST." }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.actie === "inwisselen") return json(await inwisselen(b));
    const ik = await beheerder(req);
    if (!Object.hasOwn(ACTIES, String(b.actie))) throw new Fout("Onbekende actie.");
    return json(await ACTIES[b.actie](b, ik));
  } catch (e) {
    if (e instanceof Fout) return json({ error: e.message }, e.status);
    console.error("team-beheer:", (e as Error).message);
    return json({ error: "Er ging iets mis. Probeer het nog eens." }, 500);
  }
});
