// Sends the syllabus PDF to Gemini and gets back a list of exams as JSON.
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

export async function extractEvents({ apiKey, pdfBase64, term, onStatus = () => {}, wait = sleep }) {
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
