// Edge Function "claude": l'unico posto dove vive la chiave API di Anthropic.
// L'app chiama questa funzione con il token di login; la funzione chiama Claude.
// Deploy:  supabase functions deploy claude
// Chiave:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "claude-opus-5-5";
const client = new Anthropic(); // legge ANTHROPIC_API_KEY

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const COACH =
  "Sei l'assistente di studio di una studentessa di Ingegneria Medica (laurea magistrale) con ADHD. " +
  "Scrivi in italiano, con poche parole, una cosa alla volta. Niente frasi motivazionali generiche, " +
  "niente sensi di colpa. Spingi sempre verso metodi attivi (scrittura a memoria, esercizi, simulazioni), mai la rilettura.";

const SPLIT_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, mins: { type: "integer" } },
        required: ["title", "mins"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};

type Body =
  | { task: "split"; course: string; kind: "teoria" | "esercizi"; text: string }
  | { task: "microstep"; need: string; context?: string };

function textOf(msg: Anthropic.Beta.BetaMessage): string {
  return msg.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "solo POST" }, 405);

  // Solo utenti loggati (cioè solo tu).
  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ error: "non autorizzata" }, 401);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON non valido" }, 400);
  }

  try {
    if (body.task === "split") {
      const ex = body.kind === "esercizi";
      const prompt =
        `Qui sotto c'è il testo estratto da un file di ${ex ? "esercizi" : "slide o appunti"} del corso "${body.course}". ` +
        (ex
          ? "Elenca gli esercizi (o gruppi di esercizi simili) da svolgere."
          : "Dividi il contenuto in argomenti di studio, nell'ordine del file, accorpando le slide in blocchi da 20 a 90 minuti.") +
        " Per ogni voce stima i minuti per una studentessa con ADHD che studia in modo attivo, non rileggendo. " +
        "Al massimo 25 voci, titoli brevi in italiano con l'intervallo di pagine, es. \"Filtri in frequenza (pag. 12-20)\".\n\nTESTO:\n" +
        body.text;
      const msg = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: COACH,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: SPLIT_SCHEMA } },
        messages: [{ role: "user", content: prompt }],
      } as Anthropic.Beta.MessageCreateParamsNonStreaming);
      if (msg.stop_reason === "refusal") return json({ error: "Claude non ha risposto a questa richiesta." }, 422);
      const parsed = JSON.parse(textOf(msg));
      return json({ items: parsed.items ?? [] });
    }

    if (body.task === "microstep") {
      const prompt =
        `È bloccata perché non sa da dove partire. Deve fare: «${body.need}».` +
        (body.context ? `\nContesto: ${body.context}` : "") +
        "\nRispondi con UN solo primo passo fisico, piccolissimo e concreto, che si fa in meno di 5 minuti " +
        "(es. \"Apri il PDF della lezione 7 e leggi solo i titoli delle slide 1-5\"). Massimo 30 parole. Niente elenchi, niente premesse.";
      const msg = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 2000,
        system: COACH,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        messages: [{ role: "user", content: prompt }],
      } as Anthropic.Beta.MessageCreateParamsNonStreaming);
      if (msg.stop_reason === "refusal") return json({ error: "Claude non ha risposto a questa richiesta." }, 422);
      return json({ text: textOf(msg) });
    }

    return json({ error: "task sconosciuto" }, 400);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "Troppe richieste, riprova tra un minuto." }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "Chiave Anthropic non valida." }, 500);
    if (e instanceof Anthropic.APIError) return json({ error: `Errore Claude ${e.status}` }, 502);
    return json({ error: String(e) }, 500);
  }
});
