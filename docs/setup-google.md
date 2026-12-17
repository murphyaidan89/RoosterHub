# Connect your Gmail and Google Calendar to Home

This shows your own meetings and the emails that need a reply on the Home page, feeds them into your morning digest (top three priorities, meetings, replies), and lets you manage your calendar on the **Calendar** page. In Gmail the hub reads your inbox and, when you press **Approve to Gmail drafts** on an approval, saves that email as a **draft** for you to check and send from Gmail. It never sends, deletes or changes email itself, and it doesn't save your emails anywhere. Calendar can be changed, but only when you add, edit or remove a meeting yourself on the Calendar page. Your sign-in is kept, encrypted, in your own browser only.

It takes about 15 minutes, once. You need: your Google account, and access to the Vercel project `rooster-hub`.

## Part 1: create a Google "app" for the hub (Google Cloud)

1. Go to <https://console.cloud.google.com> and sign in with the Google account whose inbox you want to see. If asked, agree to the terms.
2. At the top left, click the project picker (it may say **Select a project**), then **New project**. Name it `Rooster Hub` and click **Create**. When it's ready, make sure `Rooster Hub` is selected in the picker.
3. Turn on the two Google services the hub reads:
   1. In the search bar at the top, type `Gmail API`, open it and click **Enable**.
   2. Search `Google Calendar API`, open it and click **Enable**.
   3. Search `Google Drive API`, open it and click **Enable** (used to turn your call sheet template into a PDF and to make project decks into Google Slides; the Google Slides API is not needed).
4. Set up the sign-in screen:
   1. Search `Google Auth Platform` (or `OAuth consent screen`) and open it. Click **Get started**.
   2. **App name:** `Rooster Hub`. **User support email:** your address. Click **Next**.
   3. **Audience:** choose **External**. Click **Next**.
   4. **Contact information:** your address. Click **Next**, tick the agreement, click **Continue**, then **Create**.
5. Let your own account use it: in the left menu click **Audience**. Under **Test users** click **Add users**, type your Gmail address, and click **Save**.
6. Tell Google what the hub will ask for: in the left menu click **Data Access**, then **Add or remove scopes**. In the filter box search for and tick:
   - `.../auth/gmail.readonly`
   - `.../auth/calendar.events` (search `calendar.events`; this lets the hub add, change and remove meetings)
   - `.../auth/gmail.compose` (search `gmail.compose`; this lets the hub save drafts in your Gmail. It never sends them)
   - `.../auth/drive.file` (search `drive.file`; the hub can only see files it made itself, which it uses to turn call sheets into PDFs and then deletes)

   Click **Update**, then **Save** at the bottom of the page.
7. Create the keys: in the left menu click **Clients**, then **Create client**.
   1. **Application type:** **Web application**. **Name:** `Rooster Hub web`.
   2. Under **Authorised redirect URIs** click **Add URI** and paste each of these (one per line, exactly as written):
      - `https://rooster-hub-git-claude-project-thread-hlz5hy-n-plus-1-media.vercel.app/api/integrations/google/callback` (this pull request's preview, so you can try it before merging)
      - your main hub address followed by `/api/integrations/google/callback`. Find the main address in Vercel → `rooster-hub` → **Domains** (for example `https://rooster-hub-xxxx.vercel.app/api/integrations/google/callback`)
      - `http://localhost:3000/api/integrations/google/callback` (only needed for running the hub on a computer)
   3. Click **Create**. A box shows the **Client ID** and **Client secret**. Copy both somewhere safe for the next part (or click **Download JSON**). The secret may only be shown once.

Never paste the client secret into GitHub, a chat or a document. It only goes into Vercel.

## Part 2: give the keys to the hub (Vercel)

1. Go to <https://vercel.com>, open the team **n-plus-1-media**, then the project **rooster-hub**.
2. Click **Settings**, then **Environment Variables**.
3. Add two variables. For each one: type the **Key**, paste the **Value**, leave **Production** and **Preview** ticked, and click **Save**.
   - `GOOGLE_CLIENT_ID`: the Client ID from Part 1
   - `GOOGLE_CLIENT_SECRET`: the Client secret from Part 1 (tick **Sensitive** if offered)
4. Check `DEMO_SESSION_SECRET` is already there (it was added at setup). If not, add it with any long random string.
5. Redeploy so the keys take effect: click **Deployments**, find the newest one for this pull request's branch, click **⋯** → **Redeploy** → **Redeploy**.

## If a client secret was ever pasted anywhere else (a chat, an email, a document)

Replace it, so the old one stops working:

1. In Google Cloud → **Google Auth Platform** → **Clients**, click **Rooster Hub web**.
2. Under **Client secrets**, click **Add secret**. Copy the new secret.
3. In Vercel → **rooster-hub** → **Settings** → **Environment Variables**, find `GOOGLE_CLIENT_SECRET`, click **⋯** → **Edit**, paste the new secret, **Save**.
4. Back in Google Cloud, next to the **old** secret click **Disable**, then the bin icon to delete it.
5. Redeploy (Part 2, step 5). Anyone already connected just presses **Reconnect Google** once.

## Part 3: connect your account

1. Open the hub (the preview link, or the main address after merging) and sign in as **Leadership & Ops**.
2. On **Home**, next to **Your day**, click **Connect Google**.
3. Choose your Google account. Google will warn **"Google hasn't verified this app"**. That's expected, because it's your own private app: click **Continue**.
4. Leave every box ticked (read your email, manage drafts, view and edit calendar events, and see the Google Drive files this app uses) and click **Continue**.
5. You're back on Home. Under **Your day** the badge now says **Live · your address**, with your next meetings and up to three emails needing a reply.
6. In **Your morning digest**, press the refresh arrow. The digest now includes your meetings and the emails waiting on you. If `XAI_API_KEY` is set in Vercel, the AI ranks your **top three priorities**; without it you get the same facts as plain bullets.

## Calendar page

**Calendar** (under Work, below Inbox) has **Day**, **Week**, **Month** and **Year** views (top right). Use **Today** and the arrows to move around; click any date to open that day.

- **New meeting** (or the **+** on a day) adds one. Tick **Add a Google Meet video call** for a call link, and **Email guests about this** if Google should send invitations.
- **Edit** on a meeting changes it, or removes it with **Remove meeting** → **Yes, remove it**.
- **Join** opens the meeting's video call.

If you connected Google before 10/12/2026, the connection can only read the calendar. Press **Disconnect**, then **Connect Google** again, and allow calendar access.

If you connected before 16/12/2026, Gmail drafts and call sheet PDFs aren't allowed yet: add the two new scopes in Part 1 step 6 (and turn on the Drive API in step 3), then press **Disconnect** and **Connect Google** again on Home. The full steps are in `docs/setup-call-sheets.md`.

## Good to know

- **Reconnecting weekly.** While the Google app is in "Testing", Google asks you to sign in again every 7 days. Home will show a **Reconnect Google** button when that happens. One click fixes it.
- **Demos.** Your real inbox never shows in a demo by accident. While the hub is in demo mode, Home shows sample data by default; after connecting it shows your account until you close the browser, or until you press **Show sample data**. **Disconnect** removes access completely (Google forgets it too).
- **Only you see it.** The connection lives in the browser you connected from and belongs to the hub user you were signed in as. Other people, other browsers, and other roles in the role switcher see sample data.
- **What goes to the AI.** When the digest is refreshed with `XAI_API_KEY` set, the AI sees your meeting titles and times, plus the sender, subject and first line of up to three emails. Nothing from your inbox is saved in the hub.
- **Remove access any time** from Google's side: <https://myaccount.google.com/permissions> → **Rooster Hub** → **Remove all access**.
