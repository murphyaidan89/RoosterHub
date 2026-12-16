import "server-only";

import { after } from "next/server";

import { getMondayAdapter, type MondayAdapter } from "@/integrations/monday";
import type { HubStore } from "@/lib/db/store";
import type { Row, TableName } from "@/lib/db/registry";
import type { Actor } from "@/lib/db/store";
import { isFromMonday, markSynced, viaMonday } from "./run";
import { PROJECT_FIELDS, projectValues, TASK_FIELDS, taskValues, touches } from "./values";

/**
 * Sends hub edits to Monday, so the two stay in step both ways. Wraps the
 * store: after a task or project is added or changed in a way Monday shows,
 * the matching Monday item is updated once the page has answered (a slow or
 * failed Monday call never holds up or undoes the edit; failures show on
 * Settings → Integrations). Changes that came from Monday are not sent back.
 *
 * Only with a Monday token: the built-in boards are never written to.
 */
export function withMondayMirror(store: HubStore, adapter: () => MondayAdapter = getMondayAdapter): HubStore {
  const schedule = (actor: Actor, table: TableName, row: Row<TableName>, patch: Record<string, unknown> | null) => {
    if (isFromMonday(actor)) return;
    if (table !== "tasks" && table !== "projects") return;
    const monday = adapter();
    if (!monday.live) return;
    if (patch && !touches(table === "tasks" ? (TASK_FIELDS as string[]) : (PROJECT_FIELDS as string[]), patch)) return;
    const job = () => pushToMonday(store, monday, actor, table, row.id).catch((error) => markSynced(actor, `Couldn't update Monday: ${error instanceof Error ? error.message : "unknown error"}`).catch(() => undefined));
    try {
      after(job);
    } catch {
      // Outside a request (scripts, tests): run it now without waiting.
      void job();
    }
  };

  return {
    kind: store.kind,
    list: (viewer, table) => store.list(viewer, table),
    get: (viewer, table, id) => store.get(viewer, table, id),
    remove: (actor, table, id) => store.remove(actor, table, id),
    reset: (actor) => store.reset(actor),
    systemList: (table) => store.systemList(table),
    async insert(actor, table, values) {
      const row = await store.insert(actor, table, values);
      schedule(actor, table, row as Row<TableName>, null);
      return row;
    },
    async insertMany(actor, table, values) {
      const rows = await store.insertMany(actor, table, values);
      for (const row of rows) schedule(actor, table, row as Row<TableName>, null);
      return rows;
    },
    async update(actor, table, id, patch) {
      const row = await store.update(actor, table, id, patch);
      schedule(actor, table, row as Row<TableName>, patch as Record<string, unknown>);
      return row;
    },
    async systemInsert(actor, table, values) {
      const row = await store.systemInsert(actor, table, values);
      schedule(actor, table, row as Row<TableName>, null);
      return row;
    },
    async systemUpdate(actor, table, id, patch) {
      const row = await store.systemUpdate(actor, table, id, patch);
      schedule(actor, table, row as Row<TableName>, patch as Record<string, unknown>);
      return row;
    },
  };
}

export async function pushToMonday(store: HubStore, monday: MondayAdapter, actor: Actor, table: "tasks" | "projects", id: string): Promise<void> {
  const [profiles, projects] = await Promise.all([store.systemList("profiles"), store.systemList("projects")]);
  const people = new Map(profiles.map((row) => [row.id, row.fullName]));

  if (table === "projects") {
    const project = projects.find((row) => row.id === id);
    if (!project?.mondayId) return; // Projects are added to Monday by the team, not the hub.
    if (project.mondayId.startsWith("board:")) return; // A whole board: nothing to write on it.
    await monday.updateItem(project.mondayId, projectValues(project, people), project.name);
    return;
  }

  const task = (await store.systemList("tasks")).find((row) => row.id === id);
  if (!task) return;
  const project = projects.find((row) => row.id === task.projectId);
  if (task.mondayId) {
    await monday.updateItem(task.mondayId, taskValues(task, people, project?.name ?? ""), task.title);
    return;
  }
  // A new task on a project that's on Monday goes where that project's tasks live:
  // under its parent task, on the project's own board, on the tasks board in the
  // project's group, or as a subitem of the project item.
  if (!project?.mondayId) return;
  const values = taskValues(task, people, project.name);
  const parent = task.parentId ? (await store.systemList("tasks")).find((row) => row.id === task.parentId) : null;
  let created: { id: string } | null = null;
  if (parent?.mondayId) created = await monday.createSubitem(parent.mondayId, task.title, values);
  else if (project.mondayId.startsWith("board:")) created = await monday.createItem(project.mondayId.slice("board:".length), null, task.title, values);
  else {
    const board = (await monday.boards()).find((row) => row.kind === "tasks");
    created = board ? await monday.createItem(board.id, project.name, task.title, values) : await monday.createSubitem(project.mondayId, task.title, values);
  }
  if (created?.id) await store.systemUpdate(viaMonday(actor), "tasks", task.id, { mondayId: created.id });
}
