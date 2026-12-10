# Connect Monday.com

The hub reads your Monday account with one key, a personal API token. Until the
token is added, Admin → Integrations → Monday.com shows the hub's built-in copy
of the Rooster boards, so nothing breaks.

**Never paste the token into a chat, email or document.** It only goes into Vercel.

## 1. Copy your Monday API token (2 minutes)

1. Sign in at [monday.com](https://monday.com).
2. Click your **profile picture** in the top-right corner.
3. Click **Developers**. The Developer Center opens in a new tab.
4. On the left, click **API token**, then **Show**.
5. Click **Copy**. Keep this tab open until step 2 is done.

If you're a Monday admin you can also find it under profile picture → **Administration** → **Connections** → **Personal API token**.

The token acts as you: the hub can see and change whatever you can in Monday. When the team starts using this for real, make a separate Monday user for the hub and use its token instead.

## 2. Add it to Vercel (2 minutes)

1. Go to [vercel.com](https://vercel.com) and open the **n-plus-1-media** team.
2. Click the **rooster-hub** project.
3. Click **Settings** at the top, then **Environment Variables** on the left.
4. Under **Key**, type `MONDAY_API_TOKEN` exactly.
5. Under **Value**, paste the token.
6. Leave **Production** and **Preview** ticked (untick **Development** if you like).
7. Click **Save**.

## 3. Redeploy so the hub picks it up (1 minute)

Vercel only uses new keys on a new deployment.

1. Click **Deployments** at the top of the project.
2. Find the newest deployment for the branch you're reviewing (for the Monday work: `claude/project-thread-woi01x`).
3. Click the **⋯** menu on its row, then **Redeploy**, then **Redeploy** again to confirm.
4. Wait for the status to turn **Ready** (about 2 minutes).

## 4. Fill Monday and sync (1 minute)

1. Open the hub and sign in as **Leadership & Ops**.
2. Go to **Admin** → **Integrations**. The Monday.com panel should say **Connected** and name your account.
3. Click **Add Rooster boards to Monday** and confirm. This adds two boards to your Monday
   account, **Rooster · Projects** and **Rooster · Tasks**, filled with the hub's projects and tasks
   (all invented names). Pressing it again does nothing: boards with those names are left alone.
4. Click **Sync from Monday**. The hub links each Monday item to its project or task and says what changed.
5. Open any project (for example Leinster Coastal Classic). The **Monday.com** panel shows the item and an **Open in Monday** link.

To see the sync working, change a task's status in Monday (say, to **Done**), then press **Sync from Monday** again.

## What the sync does

- Boards with **Projects** or **Tasks** in their name are read; other boards are listed but left alone.
- Projects match by Monday ID, then the **Hub ref** column, then the exact name.
- Tasks match by Monday ID, then by title within the project named in the **Project** column (or the group).
- While the team moves over, **Monday wins on task status**. Tasks that only exist in Monday are added to the hub.
- Nothing in the hub is deleted, and every change is in the activity log under your name.
- Until the Supabase database is connected, the hub's records reset when it redeploys; just press **Sync from Monday** again.

## If something goes wrong

- **"Monday.com didn't accept the token"**: make a new token (step 1, click **Regenerate**), replace the value in Vercel (step 2, click the **⋯** next to the key → **Edit**) and redeploy (step 3).
- **Panel still says "Built-in boards"**: the key name must be exactly `MONDAY_API_TOKEN`, and you need to redeploy after adding it.
