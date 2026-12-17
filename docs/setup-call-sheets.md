# Call sheet templates, PDFs and Gmail drafts

What you get:

- **Your own call sheet design.** Upload your call sheet as a Word file with `{{placeholders}}` where the details go. For every shoot day the hub fills it in, the AI writes any extra fields (and the safety notes), and it becomes a PDF.
- **The PDF goes on the job.** It's saved on the project's **Files & links** tab and on the shoot day, and it's attached to the crew email.
- **Gmail drafts.** Any AI-written email in **Approvals** (call sheets, crew emails, client messages, invoice reminders, estimates, shoot moves) has an **Approve to Gmail drafts** button. The email, with the call sheet PDF attached, lands in your Gmail **Drafts** for you to check and send from Gmail. Nothing is sent by the hub.

It takes about 10 minutes, once. Do the three parts in order.

## Part 1: add the new tables and file storage (Supabase, 2 minutes)

1. Open <https://supabase.com/dashboard> and click the Rooster Hub project.
2. In the left menu click **SQL Editor**, then **New query**.
3. Open the file `supabase-patch-call-sheets.sql` (in the project files under **guides**), select everything in it and copy it.
4. Paste it into the SQL Editor and click **Run**. It should say **Success. No rows returned**.

That's it. It's safe to run twice. It adds two tables (templates and project files, both visible to the team only, never to crew or clients) and a private storage space called `hub-files`. You can see it under **Storage** in the left menu.

## Part 2: let Google make drafts and PDFs (Google Cloud, 5 minutes)

1. Go to <https://console.cloud.google.com> and make sure **Rooster Hub** is selected in the project picker at the top left.
2. In the search bar at the top type `Google Drive API`, open it and click **Enable**.
3. In the search bar type `Google Auth Platform` and open it. In the left menu click **Data Access**, then **Add or remove scopes**.
4. In the filter box search `gmail.compose` and tick `.../auth/gmail.compose`. Then search `drive.file` and tick `.../auth/drive.file`. Click **Update**, then **Save** at the bottom of the page.
5. Open the hub, sign in as **Leadership & Ops**, and go to **Home**.
6. Next to **Your day**, press **Disconnect**, then **Connect Google**.
7. Choose your account. On "Google hasn't verified this app" click **Continue**.
8. Leave **every** box ticked, including "Manage drafts and send emails" (the hub only ever saves drafts) and "See, edit, create and delete only the specific Google Drive files you use with this app", and click **Continue**.

Google's wording for the drafts permission mentions sending because that's how Google groups it. The hub has no send button for Gmail: it only creates drafts.

## Part 3: upload your template

1. In the hub go to **Production** → **Call sheets** tab. The **Call sheet template** box is at the top.
2. Click **How to make a template** to see every placeholder. There's a **Maverick call sheet template** link there, built from your existing call sheet: upload it as it is, or change it first.
3. Open your own call sheet in Word or Google Docs. Wherever a detail should go, type its placeholder, for example:
   - `{{Project}}`, `{{Date}}`, `{{Call time}}`, `{{Location}}`, `{{Parking}}`, `{{Nearest A&E}}`, `{{Weather}}`, `{{Sunset}}`, `{{Crew}}`, `{{Running order}}`, `{{Notes}}`
   - Capitals and spaces don't matter: `{{call time}}` works too.
   - Make up your own, such as `{{Dress code}}` or `{{Catering}}`: the AI writes those from the shoot's details.
   - For a crew table with one row per person, make a table with one row: first cell `{{#Crew table}}{{Role}}`, then `{{Name}}`, `{{Phone}}`, `{{Email}}`, last cell `{{Call}}{{/Crew table}}`. The same works for the shot schedule (`{{#Schedule}}{{Time}}` … `{{Item}}` … `{{Props}}{{/Schedule}}`), kit (`{{#Kit table}}{{Kit}}` … `{{Type}}` … `{{Brought by}}{{/Kit table}}`) and wardrobe (`{{#Wardrobe table}}{{Who}}` … `{{Wardrobe}}{{/Wardrobe table}}`, written by the AI).
   - **Map picture:** insert any picture where the map should go, right-click it → **Edit Alt Text** (Word) or **Alt text** (Google Docs) and type `Location map`. The hub swaps it for a map of the location (Google Maps when `GOOGLE_MAPS_API_KEY` is set and the Maps Static API is turned on for it, otherwise OpenStreetMap).
   - **Props per shot:** on the shoot day, **Edit running order** now has a **Props needed** box on each line.
4. Save it as Word: in Google Docs, **File** → **Download** → **Microsoft Word (.docx)**. Keep it under 4 MB.
5. Back in the hub, click **Choose file**, pick the .docx, give it a name and click **Upload template**. The hub lists the placeholders it found and which ones the AI will write.

## Using it

1. Open a shoot day (Production → a shoot) and click **Draft call sheet**. The hub builds the call sheet, the AI writes the safety notes (when `XAI_API_KEY` is set), and the PDF appears in the **Call sheet** panel and on the project's **Files & links** tab.
2. Go to **Approvals**. On the call sheet card choose:
   - **Approve** to email it to the confirmed crew with the PDF attached (needs Resend set up), or
   - **Approve to Gmail drafts** to put the email and PDF in your Gmail Drafts. Open Gmail → **Drafts**, check it and press **Send**.
3. Changed the template? On the shoot day press **Make the PDF again**.

## Good to know

- **Google must be connected in the browser you use.** The PDF from your template is made through Google Drive with your connection, so make the call sheet from the browser where you connected Google. Without it, the hub still files your filled-in template as a Word file and makes a PDF in its own layout.
- **Crew email addresses.** Drafts go to the crew's real email addresses. The made-up starting records (addresses ending `.example`) are left off.
- **No rates.** Call sheets never include rates, budgets or internal notes, even if a placeholder asks for one.
- **Restore starting records** (Settings → Workspace) clears templates and PDFs too. Upload the template again afterwards.
- **AI label.** The safety notes say they were drafted with AI and checked by the producer, and the email carries the AI-assisted line (EU AI Act Article 50).
