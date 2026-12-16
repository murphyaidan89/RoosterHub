# Connect the Supabase database

Until this is done the hub keeps its records in the web server's memory. On
Vercel that memory isn't shared between servers and is wiped on every
redeploy, so a new project can vanish, or open as "page not found" straight
after you create it. Connecting Supabase gives the hub one permanent database.
The hub switches over by itself as soon as the keys below are in Vercel.

Takes about 15 minutes. Free plan is fine to start.

## 1. Create the Supabase project

1. Go to https://supabase.com and sign in (or "Start your project" to sign up; signing in with GitHub is easiest).
2. Click **New project**.
3. Organisation: your own. Project name: `rooster-hub`.
4. Database password: click **Generate a password** and save it in your password manager. (The hub doesn't need it, but Supabase may ask for it later.)
5. Region: **West EU (Ireland)** (or Central EU, Frankfurt). This keeps data in the EU.
6. If there's a **Security** section, leave **Enable Data API** ticked.
7. Click **Create new project** and wait a minute or two until it says the project is ready.

## 2. Build the tables (one paste)

1. In the left sidebar click **SQL Editor**.
2. Click **+ New query** (or the "+" tab).
3. Open the file `supabase-setup-all.sql` (attached in the project, also in the repo at `db/supabase/setup-all.sql`), select everything (Ctrl+A / Cmd+A), copy, and paste it into the editor.
4. Click **Run** (bottom right).
5. Supabase shows "Potential issues detected" (destructive operations, and a table without row-level security / `auth.identities`). This is expected for this file: the only "destructive" line removes the hub's own starting sign-ins so the file can be re-run, and `auth.identities` is Supabase's own sign-in table, which the file adds the starting people to. Every hub table has row-level security switched on. Click **Run this query** (don't choose to add row-level security).
6. It should finish with "Success. No rows returned". The file runs as one block: if anything fails, nothing is kept, so you can just fix and run it again.

**Already ran an earlier copy successfully?** Click **Table Editor** in the sidebar. If you already see tables such as `projects`, don't run the full file again. Instead run `supabase-patch-custom-agents.sql` (in the repo at `db/supabase/patches/2026-12-16-custom-agents.sql`) the same way. If there are no tables, run the full file.

## 3. Copy three values

1. Click the **gear icon (Project Settings)** at the bottom of the left sidebar.
2. Click **Data API** (or **API**). Copy the **Project URL** (looks like `https://abcdefgh.supabase.co`).
3. Click **API Keys**.
   - Copy the **Publishable key** (starts `sb_publishable_`). If you only see the older tab, use the **anon public** key instead.
   - Copy the **Secret key** (starts `sb_secret_`; click the eye or "Reveal" first). On the older tab it's the **service_role** key. Keep this one private: never paste it into chat or email.

## 4. Put them in Vercel

1. Go to https://vercel.com, open the **rooster-hub** project.
2. **Settings** → **Environment Variables**.
3. Add these three, each with **All Environments** ticked, then **Save**:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | the Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the Publishable (or anon) key |
| `SUPABASE_SERVICE_ROLE_KEY` | the Secret (or service_role) key |

4. If `DEMO_USER_PASSWORD` is already listed there, delete it (the starting sign-ins use the built-in password).
5. Go to **Deployments**, click the **⋯** on the top one, choose **Redeploy**, and confirm. The keys only take effect after a redeploy.

## 5. Load the starting records

1. Open https://rooster-hub.vercel.app. You'll be asked to sign in again: click **Aidan Murphy**.
2. Go to **Settings → Workspace**. The Data card now says the database is connected.
3. Click **Restore starting records**. This fills the database with the starting projects, clients, crew and so on.
4. Create a test project from **Projects → New project**, open its **Tasks** tab, then refresh the page a few times: it stays put.

## Good to know

- From now on, "Restore starting records" wipes everything except people and puts the starting set back. Don't press it once you've added real work.
- The free plan pauses a project after a week with no visits; opening the Supabase dashboard and clicking **Restore** wakes it. The Pro plan ($25 a month) never pauses and has daily backups.
- The quick "Sign in as" buttons stay on while the hub is being tested. Anyone with the link can use them, so keep real client details out until proper sign-in (Google for staff, email links for clients and crew) is switched on.
