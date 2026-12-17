# Project codes, attached files and Google Drive folders

What changed on 17/12/2026, and the one thing to do on the live hub.

## What you get

- **Project codes.** Every project has its own code: M, the two-digit year it was made, a dash and four numbers (for example **M26-4821** now, **M27-…** from January). It shows next to the project name everywhere, on invoices (it's the Reference on Xero drafts), in reviews, footage, call sheets and file names. Search for it with ⌘K. Click the code on a project page to copy it. Existing projects get a code when you run the update below.
- **Attach files.** On **New Project** (section 5) and on a project's **Files & links** tab you can attach briefs, references, documents and contracts, up to 4 MB each. Bigger files: put them straight into the project's Drive folder, or paste a link.
- **A Google Drive folder for every project.** When you press **Create project**, the hub makes the project's folder in Google Drive, with the same folders inside every time, and puts the attached files in the right one, renamed with the code. Existing projects: open the project, go to **Files & links** and press **Make Drive folder**.

## Step 1: update the database (once, about 2 minutes)

1. Open the file **guides/supabase-patch-project-codes-and-drive.sql** from the project files and copy everything in it.
2. Go to supabase.com, open the Rooster project, then **SQL Editor** in the left menu, then **New query**.
3. Paste, then press **Run**. You should see "Success. No rows returned". (If Supabase warns about a destructive operation, press **Run this query**: it only replaces a function, nothing is deleted.)
4. Open any project in the hub: its code now shows under the name.

It's safe to run twice, and it includes the two earlier updates (call sheets and project links), so you don't need to check whether those were run.

## Step 2: make sure Google is connected with Drive

The folders are made in the Google account of whoever is signed in to Google in the hub on that browser.

1. In the hub, open **Settings** (bottom of the sidebar), then **Integrations**.
2. On the Google card, check it says Drive is allowed. If it says Connect, press it; if it's connected but without Drive, press **Disconnect**, then **Connect Google**, and leave every box ticked on Google's screen.
3. If Google says the app needs the Drive permission added, follow Part 1 of `setup-google.md` (turn on the Google Drive API and add the `drive.file` scope).

## Where the folders go

All project folders go into one main folder, **Rooster Projects**, in your My Drive. You can rename it, and you can move it into a shared drive (drag it in Drive): the hub keeps finding it, because it tags the folders it makes. The hub can only see folders and files it made itself, never the rest of your Drive.

## Change the layout

Open **Settings → Workspace → Project folders in Google Drive**. You can change:

- the main folder's name,
- how project folders are named (default `{code} · {client} · {project}`),
- how attached files are named (default `{code} · {type} · {name}`),
- the folders inside each project folder (a slash makes a folder inside a folder, for example `02 Pre-production/Call sheets`), and which kind of file goes in which folder.

The preview shows exactly what Drive will look like. Press **Save folder template**. New projects use it straight away; for an existing project press **Update Drive folder** on its Files & links tab to add any new folders (nothing is moved or deleted).
