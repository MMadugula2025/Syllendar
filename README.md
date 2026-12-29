# Syllendar

A Chrome extension that reads a class syllabus (PDF) and puts the exam and
project dates on your calendar.

## What it does
- Finds exams, midterms, finals and major projects or papers. It skips ordinary
  homework and readings.
- Lets you check and edit every date before anything is saved.
- Adds events to **Google Calendar** in one click, or downloads an `.ics` file
  for **Apple Calendar**.
- Can remind you 1 day before each event.

## What you need
- Google Chrome on a computer, signed in with your Google account
- The `syllendar` folder
- Your Google account added as a test user by the owner

You do **not** need an API key.

## Install
1. Unzip the folder somewhere you will keep it. Chrome loads it from there.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `syllendar` folder.
5. Click the Syllendar icon (it may be under the puzzle-piece menu).

The first time you sign in, Google may say it hasn't verified the app. That is
expected for this private app. Continue only if you got the folder from
someone you know.

## Use
### 1. Add your syllabus
Drag the PDF onto the box, or click to choose it. Type the term (for example
`Spring 2027`) so dates get the right year. Click **Find my dates**.

### 2. Check the dates
**Compare every row with your syllabus, and look for missing exams too.** AI
can make mistakes.

| You see | What it means |
|---|---|
| `?` on the calendar tile | No exact date was found. Fill it in, or the row is skipped. |
| Empty start time | It becomes an all-day event. |
| Start time, empty end | The event lasts 1 hour. |
| Text under a row | The words from your syllabus that the date came from. |
| Unticked box | The row is left out. |

Use **Add a date** for anything missing.

### 3. Remove a date
Click the trash can on the right of a row. There is no undo, but you can add the
date again. This does not delete events already in your calendar.

### 4. Put them on your calendar
**Google Calendar:** click **Add to Google Calendar** and allow access. Events go
to your main calendar. Clicking again skips events already added, including ones
you have since deleted. If you change a title or date and add again, you get a
new event and the old one stays.

**Apple Calendar (Mac):** click **Download for Apple Calendar**, then in Calendar
choose **File > Import**. A new, separate calendar is easy to remove later.

## Limits
- PDF files only, up to about 5 MB
- 10 scans per person per day, 300 per day for everyone
- Google's own Gemini limits also apply
- For people 18 or older (Gemini API terms)

## Privacy
- Your PDF goes to Syllendar's server (on Supabase) and on to Google's Gemini API.
- The server does not save the PDF or your dates. It keeps a Google account ID,
  the day and a scan count.
- If the owner uses Gemini's free tier, Google may use uploads to improve its
  products, and people may review them. Don't upload anything sensitive.
- Calendar access is for adding events to calendars you own.

## Troubleshooting
| Problem | Try |
|---|---|
| "Google sign-in isn't set up yet" | `client_id` in `manifest.json` is missing. Reload the extension after fixing it. |
| Sign-in is blocked | Ask the owner to add your Gmail as a test user. |
| Asked to allow access again | Normal: access expires after 7 days while the app is in testing. |
| "Google's AI is busy or slow" | Wait a few minutes and try again. |
| "Daily limit reached" | Try again tomorrow. |
| Changes don't show | Click the reload arrow on `chrome://extensions`, then reopen the tab. |

## For the owner

### How it works
`Extension` > `Supabase function` (checks your Google sign-in and daily limit) >
`Gemini` > dates come back to the extension > `Google Calendar` or `.ics` file

### Files
| File | Purpose |
|---|---|
| `manifest.json` | Extension settings, permissions, Google client ID |
| `config.js` | Your server's address |
| `app.html`, `app.css`, `app.js` | The page and its buttons |
| `google.js` | Sign-in and Calendar |
| `server.js` | Sends the PDF to your server |
| `ics.js` | Builds the calendar file |
| `gemini.js` | Developer testing only, used when `SERVER_URL` is empty |
| `background.js` | Opens the page from the toolbar |
| `supabase/` | Server code and usage-limit database setup |

### Server
The function is `extract`. It needs two secrets in Supabase:
`GEMINI_API_KEY` and `GOOGLE_CLIENT_ID`. Its built-in JWT check is off because it
checks Google tokens itself. It tries `gemini-3.8-flash`, then `gemini-3.6-flash`,
then `gemini-3.5-flash-lite`. Daily limits are near the bottom of `index.ts`.

### Sharing
See `SHARING.md`.
