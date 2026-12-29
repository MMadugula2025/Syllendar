import { SERVER_URL } from "./config.js";
import { extractEvents } from "./gemini.js";
import { extractViaServer } from "./server.js";
import { addToGoogle } from "./google.js";
import { buildIcs, isRealDate } from "./ics.js";

const $ = id => document.getElementById(id);
let course = "";
let chosen = null;

function say(id, message, { error = false, busy = false } = {}) {
  $(id).textContent = message;
  $(id).classList.toggle("error", error);
  $(id).classList.toggle("busy", busy);
}

if (!SERVER_URL) {
  $("devBox").hidden = false;
  chrome.storage.local.get("apiKey").then(({ apiKey }) => { if (apiKey) $("apiKey").value = apiKey; });
  $("apiKey").addEventListener("change", () =>
    chrome.storage.local.set({ apiKey: $("apiKey").value.trim() }));
}

// --- choosing a file: click or drag and drop ---
function choose(file) {
  if (!file) return;
  if (file.type !== "application/pdf") return say("status", "Choose a PDF file.", { error: true });
  chosen = file;
  $("fileName").textContent = file.name;
  $("drop").classList.add("chosen");
  say("status", "");
}
$("file").addEventListener("change", () => choose($("file").files[0]));
for (const type of ["dragenter", "dragover"]) {
  $("drop").addEventListener(type, e => { e.preventDefault(); $("drop").classList.add("over"); });
}
$("drop").addEventListener("dragleave", () => $("drop").classList.remove("over"));
$("drop").addEventListener("drop", e => {
  e.preventDefault();
  $("drop").classList.remove("over");
  choose(e.dataTransfer.files[0]);
});

const toBase64 = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(",")[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

// --- the review list ---
function addRow(event = {}, index = 0) {
  const li = $("rowTemplate").content.firstElementChild.cloneNode(true);
  li.style.animationDelay = `${index * 70}ms`;
  const get = name => li.querySelector(`[data-name="${name}"]`);
  for (const name of ["title", "date", "start_time", "end_time"]) get(name).value = event[name] || "";
  li.querySelector(".quote").textContent = event.source_text || "";  // never treat file text as HTML

  const tile = li.querySelector(".tile");
  const paint = () => {
    const ok = isRealDate(get("date").value);
    const d = new Date(`${get("date").value}T00:00:00`);
    tile.querySelector(".month").textContent = ok ? d.toLocaleString("en-US", { month: "short" }) : "";
    tile.querySelector(".day").textContent = ok ? d.getDate() : "?";
  };
  get("date").addEventListener("change", () => {
    paint();
    tile.classList.remove("flip"); void tile.offsetWidth; tile.classList.add("flip");
  });
  paint();

  const trash = li.querySelector(".trash");
  trash.setAttribute("aria-label", `Remove ${event.title || "this date"}`);
  trash.addEventListener("click", () => {
    const next = li.nextElementSibling || li.previousElementSibling;
    li.remove();
    say("result", "Date removed from this list.");
    (next ? next.querySelector(".trash") : $("addRow")).focus();   // keep keyboard users in place
  });
  $("rows").append(li);
}

function selected() {
  return [...$("rows").children].map(li => {
    const get = name => li.querySelector(`[data-name="${name}"]`);
    return {
      include: get("include").checked,
      title: get("title").value.trim() || "Exam",
      date: get("date").value,
      start_time: get("start_time").value,
      end_time: get("end_time").value,
      source_text: li.querySelector(".quote").textContent
    };
  }).filter(e => e.include && isRealDate(e.date));
}

$("extract").addEventListener("click", async () => {
  const apiKey = $("apiKey").value.trim();
  if (!SERVER_URL && !apiKey) return say("status", "Paste your test API key first.", { error: true });
  if (!chosen) return say("status", "Choose your syllabus PDF first.", { error: true });

  $("extract").disabled = true;
  say("status", "Reading your syllabus...", { busy: true });
  try {
    const request = { pdfBase64: await toBase64(chosen), term: $("term").value.trim() };
    const result = SERVER_URL
      ? await extractViaServer(request)
      : await extractEvents({ ...request, apiKey, onStatus: m => say("status", m, { busy: true }) });
    course = result.course || "";
    $("rows").replaceChildren();
    result.events.forEach(addRow);
    $("review").hidden = false;
    say("result", "");
    const undated = result.events.filter(e => !isRealDate(e.date)).length;
    say("status", `Found ${result.events.length} item(s)` +
        (undated ? `. ${undated} need a date from you.` : ".") + ` Read by ${result.model}.`);
  } catch (error) {
    say("status", error.message, { error: true });
  } finally {
    $("extract").disabled = false;
  }
});

$("addRow").addEventListener("click", () => addRow());

const nothing = () => say("result", "Tick at least one row that has a date.", { error: true });

$("download").addEventListener("click", () => {
  const events = selected();
  if (!events.length) return nothing();
  const blob = new Blob([buildIcs(events, { course, remind: $("remind").checked })], { type: "text/calendar" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "syllendar.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  say("result", `Downloaded ${events.length} event(s). Open the file to add them to Apple Calendar.`);
});

$("google").addEventListener("click", async () => {
  const events = selected();
  if (!events.length) return nothing();
  $("google").disabled = true;
  say("result", "Adding to Google Calendar...", { busy: true });
  try {
    const { added, skipped } = await addToGoogle(events, { course, remind: $("remind").checked });
    say("result", `Added ${added} event(s) to Google Calendar.` +
        (skipped ? ` Skipped ${skipped} added earlier (including any you since deleted).` : ""));
  } catch (error) {
    say("result", error.message, { error: true });
  } finally {
    $("google").disabled = false;
  }
});