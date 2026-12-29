// Builds an iCalendar (.ics) file. No browser APIs, so it is easy to test.
const pad = n => String(n).padStart(2, "0");
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isRealDate(s) {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

const escapeText = s => String(s)
  .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
  .replace(/\r?\n/g, "\\n");

// The format limits lines to 75 bytes; longer ones continue after a space.
function fold(line) {
  const enc = new TextEncoder();
  let out = "", size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) { out += "\r\n "; size = 1; }
    out += ch;
    size += n;
  }
  return out;
}

const compactDate = d => d.replaceAll("-", "");
const stamp = (d, t) => `${compactDate(d)}T${t.replace(":", "")}00`;

function shift(date, time, minutes) {
  const d = new Date(`${date}T${time}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  const iso = d.toISOString();
  return stamp(iso.slice(0, 10), iso.slice(11, 16));
}

// Same course + title + date gives the same ID every time.
function uid(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return `${h.toString(16)}@syllendar`;
}

export function buildIcs(events, { course = "", remind = true, now = new Date() } = {}) {
  const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Syllendar//EN"];

  for (const e of events) {
    if (!isRealDate(e.date)) continue;
    const title = course ? `${course}: ${e.title}` : e.title;
    lines.push("BEGIN:VEVENT", `UID:${uid(`${course}|${e.title}|${e.date}`)}`, `DTSTAMP:${dtstamp}`);

    if (TIME.test(e.start_time)) {
      // No time zone on purpose: the calendar shows it as local time.
      lines.push(`DTSTART:${stamp(e.date, e.start_time)}`);
      const end = TIME.test(e.end_time) && e.end_time > e.start_time
        ? stamp(e.date, e.end_time)
        : shift(e.date, e.start_time, 60);   // assume 1 hour
      lines.push(`DTEND:${end}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate(e.date)}`);
      lines.push(`DTEND;VALUE=DATE:${shift(e.date, "00:00", 1440).slice(0, 8)}`);
    }

    lines.push(`SUMMARY:${escapeText(title)}`);
    if (e.source_text) lines.push(`DESCRIPTION:${escapeText("From syllabus: " + e.source_text)}`);
    if (remind) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(title)}`,
                 "TRIGGER:-P1D", "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
