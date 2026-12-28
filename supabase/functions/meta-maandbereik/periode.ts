// Grenzen van een kalendermaand in Meta's tijd (een dag begint om middernacht in Californië).
// Meta telt een dag mee als zijn begin tussen since en until valt, grenzen inbegrepen, en
// staat hooguit 30 dagen toe. Van het begin van de eerste tot het begin van de laatste dag
// is dat ook bij 31 dagen genoeg.
const ZONE = "America/Los_Angeles";
const DAY = 86400000;
const laDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(d);

export function dayStart(day: string): number {
  for (const h of [7, 8]) {
    const d = new Date(`${day}T0${h}:00:00Z`);
    const hour = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" }).format(d);
    if (laDay(d) === day && hour === "00") return d.getTime() / 1000;
  }
  throw new Error(`Geen middernacht gevonden voor ${day}`);
}

// month = "2026-10"; null als er in die maand nog geen hele dag voorbij is.
export function monthRange(month: string, now = new Date()) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`Ongeldige maand: ${month}`);
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const yesterday = new Date(Date.parse(laDay(now) + "T00:00:00Z") - DAY).toISOString().slice(0, 10);
  const end = last < yesterday ? last : yesterday;
  if (end < first) return null;
  // Eén dag: until moet na since liggen, maar voor het begin van de volgende dag.
  const since = dayStart(first);
  return { since, until: Math.max(dayStart(end), since + 3600), day: end };
}

// Facebook: van de 1e 00:00 UTC tot de 1e van de volgende maand (zo rekent Business Suite), of
// tot vandaag. Het bereik bestaat vanaf 29 april 2025; de eerste hele maand is mei 2025.
export function facebookRange(month: string, now = new Date()) {
  const done = monthRange(month, now);
  if (!done || month < "2025-05") return null;
  const [y, m] = month.split("-").map(Number);
  const since = Date.UTC(y, m - 1, 1);
  const until = Math.min(Date.UTC(y, m, 1), Date.parse(done.day + "T00:00:00Z") + DAY);
  return { since: since / 1000, until: until / 1000, day: done.day };
}

// De vorige en de lopende maand, in Meta's tijd.
export function defaultMonths(now = new Date()): string[] {
  const [y, m] = laDay(now).split("-").map(Number);
  return [new Date(Date.UTC(y, m - 2, 1)), new Date(Date.UTC(y, m - 1, 1))].map((d) => d.toISOString().slice(0, 7));
}
