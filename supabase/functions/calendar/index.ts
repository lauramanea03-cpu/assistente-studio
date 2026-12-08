// Edge Function "calendar": il ponte tra l'app e i calendari.
//
//  POST { url }  (con il login)  -> scarica il calendario iCal (es. l'indirizzo segreto di Google Calendar)
//                                   e lo restituisce all'app. Serve perché il browser non può scaricarlo
//                                   direttamente (Google non lo permette dalle pagine web).
//  GET  ?t=<token>  (senza login) -> il calendario «Primo passo» con le date d'esame, da aggiungere a
//                                   Google Calendar o all'iPhone come calendario sottoscritto.
//
// Deploy (senza controllo del token, perché Google Calendar chiama il GET senza login):
//   npx supabase functions deploy calendar --no-verify-jwt
import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Solo calendari veri: la funzione non deve diventare un proxy per qualsiasi sito.
const ALLOWED = [/^calendar\.google\.com$/, /^p\d+-caldav\.icloud\.com$/, /^outlook\.(office365|live)\.com$/];
const MAX = 8 * 1024 * 1024;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") return feed(new URL(req.url).searchParams.get("t") ?? "");
  if (req.method !== "POST") return json({ error: "metodo non ammesso" }, 405);

  // Il download dei calendari è solo per chi ha fatto l'accesso.
  const sb = createClient(SB_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ error: "Accedi dal Profilo per leggere il calendario." }, 401);

  let target: URL;
  try {
    const { url } = await req.json();
    target = new URL(String(url).trim().replace(/^webcal:/i, "https:"));
  } catch {
    return json({ error: "Indirizzo non valido." }, 400);
  }
  if (target.protocol !== "https:" || !ALLOWED.some((r) => r.test(target.hostname))) {
    return json({ error: "Usa l'«indirizzo segreto in formato iCal» di Google Calendar (o un link iCloud/Outlook)." }, 400);
  }

  try {
    const r = await fetch(target, { headers: { "User-Agent": "PrimoPasso-Calendar/1.0" } });
    if (!r.ok) return json({ error: `Il calendario ha risposto ${r.status}: controlla l'indirizzo.` }, 502);
    const text = await r.text();
    if (text.length > MAX) return json({ error: "Calendario troppo grande." }, 413);
    if (!text.includes("BEGIN:VCALENDAR")) return json({ error: "Questo indirizzo non è un calendario iCal." }, 502);
    return json({ ics: text });
  } catch (e) {
    return json({ error: "Non riesco a scaricare il calendario: " + String(e) }, 502);
  }
});

// ---- Calendario «Primo passo» (date d'esame) ----

type Exam = { id: string; kind: string; date: string };
type Course = { name: string; exams?: Exam[]; archived?: boolean };

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const day = (d: string) => d.replaceAll("-", "");
const nextDay = (d: string) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10).replaceAll("-", ""); };

async function feed(token: string) {
  if (token.length < 20) return new Response("Calendario non trovato", { status: 404 });
  const admin = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: p, error } = await admin.from("records").select("user_id")
    .eq("collection", "profile").eq("deleted", false).eq("data->>calToken", token).maybeSingle();
  if (error) return new Response("Errore: " + error.message, { status: 500 });
  if (!p) return new Response("Calendario non trovato", { status: 404 });

  const { data: rows } = await admin.from("records").select("data")
    .eq("user_id", p.user_id).eq("collection", "courses").eq("deleted", false);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Primo passo//Assistente di studio//IT", "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Primo passo · esami", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H",
  ];
  for (const r of rows ?? []) {
    const c = r.data as Course;
    if (c.archived) continue;
    for (const e of c.exams ?? []) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) continue;
      lines.push(
        "BEGIN:VEVENT", `UID:${e.id}@primopasso`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${nextDay(e.date)}`,
        `SUMMARY:${esc(`Esame ${e.kind}: ${c.name}`)}`, "TRANSP:TRANSPARENT", "END:VEVENT",
      );
    }
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: { ...cors, "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "max-age=900" },
  });
}
