# Connect Monday.com

The hub reads your Monday account with one key, a personal API token. Until the
token is added, Settings → Integrations → Monday.com shows the hub's built-in copy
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
2. Go to **Settings** → **Integrations**. The Monday.com panel should say **Connected** and name your account.
3. Click **Add Rooster boards to Monday** and confirm. This adds two boards to your Monday
   account, **Rooster · Projects** and **Rooster · Tasks**, filled with the hub's projects and tasks
   (all invented names). Pressing it again does nothing: boards with those names are left alone.
4. Click **Sync from Monday**. The hub links each Monday item to its project or task and says what changed.
5. Open any project (for example Leinster Coastal Classic). The **Monday.com** panel shows the item and an **Open in Monday** link.

## 5. Turn on automatic updates (1 minute)

Do this on the **live hub** at [rooster-hub.vercel.app](https://rooster-hub.vercel.app), not a preview: Monday has to be able to reach the hub, and previews sit behind the Vercel sign-in.

1. Sign in as **Leadership & Ops** and go to **Settings** → **Integrations**.
2. In the Monday.com panel, click **Turn on automatic updates**.
3. The panel now shows **Automatic updates on**.

From then on:

- **Monday → hub:** when someone adds, renames or changes an item on the Rooster boards, Monday tells the hub and the change appears within a few seconds. Refresh the page to see it.
- **Hub → Monday:** when someone changes a linked task or project in the hub (name, status, due date, owner, phase, priority; for projects stage, health, producer, dates, next milestone), the Monday item is updated straight away. A new task on a project that's on Monday is added to the Rooster · Tasks board in that project's group.
- **Every morning** a catch-up sync runs in case Monday missed telling the hub about something.

To try it: change a task's status in Monday to **Done**, wait a few seconds, then refresh the project page in the hub.

To turn automatic updates off, open the board in Monday, click **Integrate** at the top right, and remove the **Webhooks** entries.

## What the sync does

Every board in your Monday account comes in, whatever it's called:

| Board name has… | How it comes in |
| --- | --- |
| **Projects**, **Jobs**, **Productions** or **Shoots** | Each item becomes a project. Its subitems become the project's tasks. |
| **Tasks** or **To-do** | Each item becomes a task on the project named in its **Project** column, or its group. |
| Anything else | The whole board becomes one project, named after the board. Its items become tasks, and their subitems become subtasks. |

- Columns are read by name first (**Status**, **Owner**, **Due**, **Timeline**, **Client**, **Priority**, **Phase**) and otherwise by type (the first status, people, date or timeline column), so boards set up any way still map.
- A project's client comes from a **Client** (or Company/Customer) column. If a board has none, the project goes under a client called **Client to be confirmed**, which you can rename or change later.
- Owners are matched to the team by name. Nobody is invited or given access by the sync.
- Each Monday item keeps its Monday ID in the hub, so syncing again never makes duplicates.
- Whichever side changed last wins. Money, rates and internal notes never go to Monday.
- Nothing in the hub is deleted, and every change is in the activity log as "… via Monday.com".

## If something goes wrong

- **"Monday.com didn't accept the token"**: make a new token (step 1, click **Regenerate**), replace the value in Vercel (step 2, click the **⋯** next to the key → **Edit**) and redeploy (step 3).
- **"Monday couldn't reach the hub"** when turning on automatic updates: press it on rooster-hub.vercel.app, not on a preview link.
- **"Last sync failed: Couldn't update Monday"**: the hub couldn't send an edit to Monday (often a column was renamed in Monday). The edit is safe in the hub; fix the column name or press **Sync from Monday**.
- **Panel still says "Built-in boards"**: the key name must be exactly `MONDAY_API_TOKEN`, and you need to redeploy after adding it.
