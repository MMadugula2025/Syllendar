// Sends the PDF to your own server, which holds the Gemini key.
import { SERVER_URL } from "./config.js";
import { getToken } from "./google.js";

export async function extractViaServer({ pdfBase64, term }) {
  const token = await getToken();
  const response = await fetch(SERVER_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ pdfBase64, term })
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) await chrome.identity.removeCachedAuthToken({ token });
  if (!response.ok) throw new Error(body.error || `Server error (${response.status})`);
  return body;
}
