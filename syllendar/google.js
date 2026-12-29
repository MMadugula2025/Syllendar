// Google sign-in and Google Calendar.
const EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

export const isConfigured = () =>
  !chrome.runtime.getManifest().oauth2.client_id.startsWith("REPLACE_ME");

export async function getToken() {
  if (!isConfigured()) throw new Error("Google sign-in isn't set up yet. See SHARING.md.");
  const { token } = await chrome.identity.getAuthToken({ interactive: true });
  if (!token) throw new Error("Google sign-in was cancelled.");
  return token;
}

// Same course + title + date gives the same ID, so clicking twice can't duplicate.
async function eventId(course, e) {
  const bytes = new TextEncoder().encode(`${course}|${e.title}|${e.date}`);
  const hash = await crypto.subtle.digest("SHA-1", bytes);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function addMinutes(date, time, minutes) {
  const d = new Date(`${date}T${time}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 19);
}

export async function toGoogleEvent(e, { course, remind, timeZone }) {
  let start, end;
  if (e.start_time) {
    const endTime = e.end_time > e.start_time
      ? `${e.date}T${e.end_time}:00` : addMinutes(e.date, e.start_time, 60);
    start = { dateTime: `${e.date}T${e.start_time}:00`, timeZone };
    end = { dateTime: endTime, timeZone };
  } else {
    start = { date: e.date };
    end = { date: addMinutes(e.date, "00:00", 1440).slice(0, 10) };
  }
  return {
    id: await eventId(course, e),
    summary: course ? `${course}: ${e.title}` : e.title,
    description: e.source_text ? `From syllabus: ${e.source_text}` : "",
    start, end,
    reminders: { useDefault: false, overrides: remind ? [{ method: "popup", minutes: 1440 }] : [] }
  };
}

export async function addToGoogle(events, options) {
  const token = await getToken();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let added = 0, skipped = 0;
  for (const e of events) {
    const response = await fetch(EVENTS, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(await toGoogleEvent(e, { ...options, timeZone }))
    });
    if (response.ok) { added++; continue; }
    if (response.status === 409) { skipped++; continue; }   // already there
    if (response.status === 401) await chrome.identity.removeCachedAuthToken({ token });
    const body = await response.json().catch(() => ({}));
    throw new Error(`${body.error?.message || "Google Calendar error"} (${added} added before this)`);
  }
  return { added, skipped };
}
