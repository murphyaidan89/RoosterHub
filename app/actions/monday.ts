"use server";

import { revalidatePath } from "next/cache";

import { buildMondayDemo, getMondayAdapter } from "@/integrations/monday";
import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { buildSeed } from "@/lib/db/seed";
import { describePlan, planSync } from "@/lib/monday/sync";

type Result = { ok: true; message: string } | { ok: false; error: string };
const fail = (error: unknown): Result => ({ ok: false, error: error instanceof Error ? error.message : "Something went wrong." });

async function leader() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership") throw new PermissionError("Monday.com settings are for Leadership & Ops.");
  return actor;
}

async function markSynced(actor: Awaited<ReturnType<typeof leader>>, error: string | null) {
  const store = getStore();
  const row = (await store.list(actor.viewer, "integrations")).find((integration) => integration.key === "monday");
  if (row) await store.update(actor, "integrations", row.id, error ? { error } : { lastSyncAt: new Date().toISOString(), error: null });
}

/**
 * Pulls boards and items from Monday and links or adds them in the hub
 * (lib/monday/sync.ts). Every change goes through the store, so each one is
 * checked against the viewer's access and written to the activity log.
 */
export async function syncFromMonday(): Promise<Result> {
  let actor: Awaited<ReturnType<typeof leader>> | null = null;
  try {
    actor = await leader();
    const monday = getMondayAdapter();
    const store = getStore();
    const boards = (await monday.boards()).filter((board) => board.kind !== "other");
    if (boards.length === 0) return { ok: true, message: "No project or task boards found in Monday. Board names need the word \"Projects\" or \"Tasks\"." };
    const items = (await Promise.all(boards.map((board) => monday.items(board.id)))).flat();
    const [projects, tasks, people] = await Promise.all([store.list(actor.viewer, "projects"), store.list(actor.viewer, "tasks"), store.list(actor.viewer, "profiles")]);
    const plan = planSync({ boards, items, projects, tasks, people });

    for (const link of plan.linkProjects) await store.update(actor, "projects", link.projectId, { mondayId: link.mondayId });
    for (const link of plan.linkTasks) await store.update(actor, "tasks", link.taskId, { mondayId: link.mondayId });
    const now = new Date().toISOString();
    for (const change of plan.updateTasks) await store.update(actor, "tasks", change.taskId, { status: change.to, lastConfirmedAt: now });
    for (const task of plan.newTasks) {
      await store.insert(actor, "tasks", {
        title: task.title,
        projectId: task.projectId,
        phase: task.phase,
        assigneeId: task.assigneeId,
        start: null,
        due: task.due,
        status: task.status,
        priority: task.priority,
        parentId: null,
        dependsOn: null,
        notes: "Brought across from Monday.com.",
        lastConfirmedAt: now,
        snoozedUntil: null,
        mondayId: task.mondayId,
      });
    }
    await markSynced(actor, null);
    revalidatePath("/", "layout");
    return { ok: true, message: `${monday.live ? "Synced from Monday.com" : "Synced from the built-in Monday boards"}: ${describePlan(plan)}` };
  } catch (error) {
    if (actor) await markSynced(actor, error instanceof Error ? error.message : "Sync failed.").catch(() => undefined);
    return fail(error);
  }
}

/**
 * Creates the demo boards in the connected Monday account, built from the
 * hub's starting records. Boards that already exist are left alone, so a
 * second press does nothing.
 */
export async function fillMondayWithDemo(): Promise<Result> {
  try {
    await leader();
    const monday = getMondayAdapter();
    if (!monday.live) return { ok: false, error: "Add MONDAY_API_TOKEN in Vercel first. Until then the hub uses its built-in Monday boards." };
    const result = await monday.createBoards(buildMondayDemo(buildSeed()));
    revalidatePath("/admin", "layout");
    const made = result.created.map((board) => `${board.name} (${board.items} items)`).join(" and ");
    if (!made) return { ok: true, message: `Nothing to add: ${result.skipped.join(" and ")} ${result.skipped.length === 1 ? "is" : "are"} already in Monday.` };
    return { ok: true, message: `Added ${made} to Monday.${result.skipped.length ? ` Left ${result.skipped.join(" and ")} as it was.` : ""} Now press "Sync from Monday".` };
  } catch (error) {
    return fail(error);
  }
}
