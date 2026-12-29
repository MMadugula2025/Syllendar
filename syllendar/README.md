# Syllendar (v0.2)

Upload a syllabus PDF, check the dates, add them to your calendar.

## Try it now (developer testing)
1. `chrome://extensions` > Developer mode > Load unpacked (or reload the card).
2. Paste your Gemini key in the "Developer testing only" box.
3. Upload, check the dates, then **Download for Apple Calendar** (works today)
   or **Add to Google Calendar** (needs step 1 in SHARING.md).

## Files
- `app.html`, `app.css`, `app.js`: the page
- `google.js`: Google sign-in and Calendar
- `server.js`, `config.js`: talking to your server
- `supabase/`: the server that holds the Gemini key
- `gemini.js`: direct Gemini call, for testing only
- `ics.js`: the calendar file
