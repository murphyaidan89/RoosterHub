import "server-only";

import { boardKind, getMondayAdapter, type MondayAdapter, type MondayBoard, type MondayItem } from "@/integrations/monday";
import { getStore } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import type { Option, OptionSet } from "@/lib/labels";
import { planSync, type ExtraOptions, type SyncPlan } from "./sync";

/**
 * Applies a sync from Monday to the hub. Used by "Sync from Monday" (a
 * person), the webhook (Monday telling the hub an item changed) and the daily
 * catch-up. Writes go through the store's system methods with an actor whose
 * name ends in VIA_MONDAY, so the activity log says where a change came from
 * and the mirror (./mirror.ts) never sends it straight back to Monday.
 */
export const VIA_MONDAY = " via Monday.com";

export function viaMonday(actor: Actor): Actor {
  return actor.name.endsWith(VIA_MONDAY) ? actor : { ...actor, name: `${actor.name}${VIA_MONDAY}` };
}

export function isFromMonday(actor: Actor): boolean {
  return actor.name.endsWith(VIA_MONDAY);
}

async function extraOptions(): Promise<ExtraOptions> {
  const rows = await getStore().systemList("customOptions");
  const extra: ExtraOptions = {};
  for (const row of rows) {
    const set = row.optionSet as OptionSet;
    extra[set] = [...(extra[set] ?? []), { value: row.value, label: row.label, tone: row.tone } satisfies Option];
  }
  return extra;
}

/** Clients added for Monday projects whose board names none; one shared record. */
export const NO_CLIENT_NAME = "Client to be confirmed";

export async function applyPlanFromMonday(actor: Actor, boards: MondayBoard[], items: MondayItem[]): Promise<SyncPlan> {
  const store = getStore();
  const by = viaMonday(actor);
  const [projects, tasks, people, clients, extra] = await Promise.all([
    store.systemList("projects"),
    store.systemList("tasks"),
    store.systemList("profiles"),
    store.systemList("clients"),
    extraOptions(),
  ]);
  const plan = planSync({ boards, items, projects, tasks, people, extra });
  const now = new Date().toISOString();

  // New projects, each with a client: matched by name, otherwise added.
  const clientIds = new Map(clients.map((row) => [row.name.trim().toLowerCase(), row.id]));
  const clientFor = async (name: string | null) => {
    const wanted = (name ?? NO_CLIENT_NAME).trim();
    const found = clientIds.get(wanted.toLowerCase());
    if (found) return found;
    const created = await store.systemInsert(by, "clients", {
      name: wanted,
      kind: "other" as never,
      brands: [],
      billingAddress: "",
      paymentTermsDays: 30,
      currency: "EUR",
      accountingId: null,
      ownerId: null,
      website: null,
      brandKit: null,
      seasonMonth: null,
    });
    clientIds.set(wanted.toLowerCase(), created.id);
    return created.id;
  };
  const projectIds = new Map<string, string>(); // project key → new hub id
  for (const project of plan.newProjects) {
    const row = await store.systemInsert(by, "projects", {
      name: project.name,
      clientId: await clientFor(project.clientName),
      template: "other",
      tier: null,
      producerId: project.producerId,
      stage: project.stage,
      health: project.health,
      startDate: project.startDate,
      endDate: project.endDate,
      nextMilestone: project.nextMilestone,
      locationId: null,
      summary: "Brought across from Monday.com.",
      driveUrl: null,
      frameioUrl: null,
      mondayId: project.key,
      reviewRounds: 2,
      rainLimitPct: 60,
      windLimitMph: 25,
    });
    projectIds.set(project.key, row.id);
  }

  for (const link of plan.linkProjects) await store.systemUpdate(by, "projects", link.projectId, { mondayId: link.mondayId });
  for (const change of plan.updateProjects) await store.systemUpdate(by, "projects", change.id, change.patch);
  for (const link of plan.linkTasks) await store.systemUpdate(by, "tasks", link.taskId, { mondayId: link.mondayId });
  for (const change of plan.updateTasks) await store.systemUpdate(by, "tasks", change.id, { ...change.patch, lastConfirmedAt: now });

  // New tasks: top-level ones in one go, then subtasks level by level so each finds its parent.
  const taskIds = new Map(tasks.filter((row) => row.mondayId).map((row) => [row.mondayId!, row.id]));
  let pending = plan.newTasks.filter((task) => task.projectId ?? projectIds.get(task.projectKey ?? ""));
  for (let level = 0; pending.length && level < 5; level += 1) {
    const ready = pending.filter((task) => !task.parentMondayId || taskIds.has(task.parentMondayId) || !pending.some((row) => row.mondayId === task.parentMondayId));
    if (ready.length === 0) break;
    const rows = await store.insertMany(
      by,
      "tasks",
      ready.map((task) => ({
        title: task.title,
        projectId: (task.projectId ?? projectIds.get(task.projectKey!))!,
        phase: task.phase,
        assigneeId: task.assigneeId,
        start: task.start,
        due: task.due,
        status: task.status,
        priority: task.priority,
        parentId: task.parentMondayId ? (taskIds.get(task.parentMondayId) ?? null) : null,
        dependsOn: null,
        notes: "Brought across from Monday.com.",
        lastConfirmedAt: now,
        snoozedUntil: null,
        mondayId: task.mondayId,
      })),
    );
    rows.forEach((row) => row.mondayId && taskIds.set(row.mondayId, row.id));
    const done = new Set(ready.map((task) => task.mondayId));
    pending = pending.filter((task) => !done.has(task.mondayId));
  }
  return plan;
}

/** Every board: the button and the daily catch-up. */
export async function syncAllFromMonday(actor: Actor, monday: MondayAdapter = getMondayAdapter()): Promise<SyncPlan | null> {
  const boards = (await monday.boards()).filter((board) => board.kind !== "other");
  if (boards.length === 0) return null;
  const items = (await Promise.all(boards.map((board) => monday.items(board.id)))).flat();
  const plan = await applyPlanFromMonday(actor, boards, items);
  await markSynced(actor, null);
  return plan;
}

/** Just these items: what a webhook asks for. */
export async function syncItemsFromMonday(actor: Actor, itemIds: string[], monday: MondayAdapter = getMondayAdapter()): Promise<SyncPlan> {
  const items = await monday.itemsById(itemIds);
  const boards = [...new Map(items.map((item) => [item.boardId, { id: item.boardId, name: item.boardName ?? "", kind: boardKind(item.boardName ?? ""), items: 0, url: null, updatedAt: null } satisfies MondayBoard])).values()];
  const plan = await applyPlanFromMonday(actor, boards, items);
  await markSynced(actor, null);
  return plan;
}

export async function markSynced(actor: Actor, error: string | null) {
  const store = getStore();
  const row = (await store.systemList("integrations")).find((integration) => integration.key === "monday");
  if (row) await store.systemUpdate(viaMonday(actor), "integrations", row.id, error ? { error } : { lastSyncAt: new Date().toISOString(), error: null });
}
