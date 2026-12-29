// Server for Syllendar. Holds the Gemini key so users never see it.
// Secrets to set: GEMINI_API_KEY, GOOGLE_CLIENT_ID
// Tried in order. If the first is busy, the next one gets a turn.
const MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const BUSY = [408, 429, 500, 502, 503, 504];   // temporary errors worth retrying
const TRIES = 3;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Waits about 2s, then 4s, between tries. Other errors (bad key, etc.) stop at once.
async function fetchWithRetry(options, onStatus, wait) {
  let message = "";
  for (const model of MODELS) {
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const response = await fetch(`${BASE}/${model}:generateContent`, options);
      const body = await response.json().catch(() => ({}));
      if (response.ok) return { body, model };
      message = body.error?.message || `Gemini request failed (${response.status})`;
      if (!BUSY.includes(response.status)) throw new Error(message);
      if (attempt < TRIES) {
        onStatus(`${model} is busy. Retrying (${attempt + 1} of ${TRIES})...`);
        await wait(1000 * 2 ** attempt + Math.random() * 500);
      } else {
        onStatus(`${model} is still busy.`);
      }
    }
  }
  throw new Error(`${message} All models were tried; wait a few minutes.`);
}

const SCHEMA = {
  type: "object",
  properties: {
    course: { type: "string" },
    events: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          date: { type: "string", description: "YYYY-MM-DD, or empty if not stated" },
          start_time: { type: "string", description: "24-hour HH:MM, or empty" },
          end_time: { type: "string", description: "24-hour HH:MM, or empty" },
          source_text: { type: "string", description: "the syllabus words this came from" }
        },
        required: ["title", "date", "start_time", "end_time", "source_text"]
      }
    }
  },
  required: ["course", "events"]
};

async function extractEvents({ apiKey, pdfBase64, term, onStatus = () => {}, wait = sleep }) {
  const prompt =
    "List the major graded dates in this syllabus: exams, midterms, finals, " +
    "major projects and papers. Skip ordinary homework and readings. " +
    "Never guess. If a date or time is not stated (for example only 'Week 7'), " +
    "leave it empty and keep the wording in source_text. " +
    (term ? `The term is ${term}.` : "");

  const options = {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ parts: [
        { inline_data: { mime_type: "application/pdf", data: pdfBase64 } },
        { text: prompt }
      ] }],
      generationConfig: {
        responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: SCHEMA } }
      }
    })
  };

  const { body, model } = await fetchWithRetry(options, onStatus, wait);
  const text = (body.candidates?.[0]?.content?.parts || [])
    .filter(p => !p.thought)
    .map(p => p.text || "")
    .join("");
  if (!text) throw new Error("Gemini returned no answer. Try again.");
  return { ...JSON.parse(text), model };
}

const MAX_PDF_CHARS = 7_000_000;   // about a 5 MB PDF
const USER_LIMIT = 10;             // scans per person per day
const TOTAL_LIMIT = 300;           // scans per day for everyone: your cost ceiling

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const reply = (status, data) => new Response(JSON.stringify(data),
  { status, headers: { ...cors, "Content-Type": "application/json" } });

// Accept only Google tokens that were issued to this extension.
async function googleUser(request) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
  if (!token) return null;
  const res = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(token));
  if (!res.ok) return null;
  const info = await res.json();
  return info.aud === Deno.env.get("GOOGLE_CLIENT_ID") ? info.sub : null;
}

async function claimScan(user) {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  const key = (keys && JSON.parse(keys).default) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/claim_scan`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user: user, p_user_limit: USER_LIMIT, p_total_limit: TOTAL_LIMIT })
  });
  if (!res.ok) throw new Error("usage check failed");
  return await res.json();
}

export async function handle(request) {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply(405, { error: "Use POST." });
  try {
    const user = await googleUser(request);
    if (!user) return reply(401, { error: "Please sign in with Google again." });
    const { pdfBase64, term } = await request.json();
    if (typeof pdfBase64 !== "string" || !pdfBase64.startsWith("JVBER")) {
      return reply(400, { error: "That file isn't a PDF." });
    }
    if (pdfBase64.length > MAX_PDF_CHARS) return reply(413, { error: "PDF is too large (5 MB limit)." });
    if (!(await claimScan(user))) return reply(429, { error: "Daily limit reached. Try again tomorrow." });
    const result = await extractEvents({
      apiKey: Deno.env.get("GEMINI_API_KEY"), pdfBase64, term: String(term || "").slice(0, 40)
    });
    return reply(200, result);
  } catch (error) {
    console.error(error.message);
    return reply(502, { error: "Couldn't read the syllabus. Try again in a few minutes." });
  }
}

Deno.serve(handle);
