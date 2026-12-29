# Sharing Syllendar with other people

Your extension ID: `fooebfbbfcbopkepimfeleknifenemil`
(fixed by the "key" line in manifest.json, so it is the same on every computer)

## Setup you do once
1. Google Cloud Console: create a project, enable the **Google Calendar API**, set up
   the consent screen (External), add the `openid` and `calendar.events.owned` scopes.
2. Create an OAuth client of type **Chrome Extension** using the ID above.
   Put the client ID in manifest.json.
3. Publish the consent screen ("In production"). No verification needed for personal
   use under 100 users; people click through an "unverified app" warning.
4. Deploy the server so nobody needs a Gemini key (commands below).
   Then set SERVER_URL in config.js.
5. Zip the folder (leave out `supabase/`) and send it.

## What each person does
1. Unzip it somewhere permanent.
2. `chrome://extensions` > turn on Developer mode > Load unpacked > pick the folder.
3. Click the Syllendar icon. Be signed in to Chrome with Google.
Updates are manual: send a new zip, they replace the folder and click reload.

## Server
Use a Gemini key from a project with billing turned on, and set a budget alert.

    supabase login
    supabase link --project-ref YOUR_REF
    supabase db push --dry-run     # read what would change first
    supabase db push
    supabase secrets set GEMINI_API_KEY=... GOOGLE_CLIENT_ID=...
    supabase functions deploy extract --no-verify-jwt

`--no-verify-jwt` turns off Supabase's own login check; the function instead rejects
anyone without a Google token issued to this extension. Daily limits are in index.ts.

## Gemini terms
https://ai.google.dev/gemini-api/terms : not for apps likely to be used by under-18s;
users in the EEA, UK or Switzerland require the paid service.
