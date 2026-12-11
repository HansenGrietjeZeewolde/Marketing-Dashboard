// =====================================================================
// invite-user — een collega uitnodigen voor het dashboard (alleen beheer)
// ---------------------------------------------------------------------
// POST { naam, email, rol: "marketing" | "management", return_to? }
// Stuurt de uitnodigingsmail van Supabase Auth (link naar het dashboard,
// daar kiest de collega een wachtwoord), zet naam en rol en geeft toegang
// tot alle vier de locaties.
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
const PREVIEW = /^https:\/\/marketing-dashboard-si1c-[a-z0-9-]+\.vercel\.app$/;
const ROLLEN = ["marketing", "management"];
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

function origin(value: unknown) {
  try {
    const o = new URL(String(value ?? "")).origin;
    return o === SITE_URL || PREVIEW.test(o) ? o : SITE_URL;
  } catch { return SITE_URL; }
}

async function isBeheer(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const { data } = await db.auth.getUser(token);
  if (!data.user) return false;
  const { data: p } = await db.from("profiles").select("role").eq("id", data.user.id).single();
  if (!p?.role) return false;
  const { data: r } = await db.from("rol_rechten").select("mag").eq("rol", p.role).eq("app", "marketing-beheer").maybeSingle();
  return Boolean(r?.mag);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await isBeheer(req))) return json({ error: "Alleen beheer kan collega's uitnodigen." }, 403);

  const body = await req.json().catch(() => ({}));
  const naam = String(body.naam ?? "").trim().slice(0, 120);
  const email = String(body.email ?? "").trim().toLowerCase();
  const rol = String(body.rol ?? "");
  if (!naam) return json({ error: "Vul een naam in." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Dit e-mailadres klopt niet." }, 400);
  if (!ROLLEN.includes(rol)) return json({ error: "Kies Marketing of Management." }, 400);

  const { data: bestaand } = await db.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (bestaand) return json({ error: "Deze persoon heeft al toegang." }, 409);

  const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
    data: { full_name: naam }, redirectTo: `${origin(body.return_to)}/`
  });
  if (error || !data.user) return json({ error: error?.message ?? "Uitnodigen lukte niet." }, 400);

  const id = data.user.id;
  const { error: pErr } = await db.from("profiles").upsert({ id, email, full_name: naam, role: rol }, { onConflict: "id" });
  if (pErr) return json({ error: pErr.message }, 500);
  const { data: locaties } = await db.from("locations").select("id");
  if (locaties?.length) {
    await db.from("location_members").upsert(locaties.map((l: any) => ({ user_id: id, location_id: l.id })),
      { onConflict: "user_id,location_id", ignoreDuplicates: true });
  }
  return json({ ok: true, id, email, naam, rol });
});
