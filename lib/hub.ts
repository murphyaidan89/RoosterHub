import "server-only";

import { cache } from "react";

import { actorFor } from "@/lib/auth/actor";
import { requireStaff, requireUser, type SessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Viewer } from "@/lib/db/policies";
import type { Row, TableName } from "@/lib/db/registry";
import { setCustomOptions } from "@/lib/labels";
import { sortProjects, sortTasks } from "@/lib/order";
import { projectTitle } from "@/lib/projects/code";

/**
 * What a server page needs: who's asking, the store, and cached reads as that
 * person (so several components on one page share one query per table).
 */
export type Hub = {
  user: SessionUser;
  viewer: Viewer;
  isLeadership: boolean;
  isStaff: boolean;
  load: <N extends TableName>(table: N) => Promise<Row<N>[]>;
  actor: ReturnType<typeof actorFor>;
};

function build(user: SessionUser): Hub {
  const viewer = { id: user.id, role: user.role };
  const store = getStore();
  const cacheMap = new Map<TableName, Promise<unknown>>();
  return {
    user,
    viewer,
    isLeadership: user.role === "leadership",
    isStaff: user.role === "leadership" || user.role === "employee",
    actor: actorFor(user),
    load: <N extends TableName>(table: N) => {
      if (!cacheMap.has(table))
        cacheMap.set(
          table,
          store.list(viewer, table).then((rows) => {
            // Clients and freelancers never see archived projects; the team finds them under Projects → Archived.
            const shown = table === "projects" && (user.role === "client" || user.role === "freelance") ? rows.filter((row) => !(row as Row<"projects">).archivedAt) : rows;
            return inHubOrder(table, shown);
          }),
        );
      return cacheMap.get(table) as Promise<Row<N>[]>;
    },
  };
}

/** Projects and tasks always come back closest date first (lib/order.ts). */
function inHubOrder<N extends TableName>(table: N, rows: Row<N>[]): Row<N>[] {
  if (table === "tasks") return sortTasks(rows as Row<"tasks">[]) as Row<N>[];
  if (table === "projects") return sortProjects(rows as Row<"projects">[]) as Row<N>[];
  return rows;
}

/** Loads the team's own dropdown options so every label on the page knows them. */
async function withOptions(hub: Hub): Promise<Hub> {
  setCustomOptions(await hub.load("customOptions"));
  return hub;
}

export const staffHub = cache(async (): Promise<Hub> => withOptions(build(await requireStaff())));
export const anyHub = cache(async (): Promise<Hub> => withOptions(build(await requireUser())));

/** id → display name maps for linked fields. */
export async function lookups(hub: Hub) {
  const [projects, clients, profiles, crew, shootDays, deliverables] = await Promise.all([
    hub.load("projects"),
    hub.load("clients"),
    hub.load("profiles"),
    hub.load("crew"),
    hub.load("shootDays"),
    hub.load("deliverables"),
  ]);
  // Project lists, pickers and grids everywhere (reviews, footage, invoices…) show the code first.
  const projectNames = Object.fromEntries(projects.map((row) => [row.id, projectTitle(row)]));
  const plainNames = Object.fromEntries(projects.map((row) => [row.id, row.name]));
  return {
    projects: projectNames,
    /** Names without the code, for short labels ("Kilbrannagh · day 2"). */
    projectNames: plainNames,
    clients: Object.fromEntries(clients.map((row) => [row.id, row.name])),
    people: Object.fromEntries(profiles.filter((row) => row.role === "leadership" || row.role === "employee").map((row) => [row.id, row.fullName])),
    allPeople: Object.fromEntries(profiles.map((row) => [row.id, row.fullName])),
    crew: Object.fromEntries(crew.map((row) => [row.id, row.name])),
    shootDays: Object.fromEntries(
      shootDays.map((row) => [row.id, `${plainNames[row.projectId]?.split(" · ")[0] ?? ""} · day ${row.dayNumber} · ${row.date.split("-").reverse().join("/")}`]),
    ),
    deliverables: Object.fromEntries(deliverables.map((row) => [row.id, row.title])),
  };
}

/** Saved views for a table key, as the DataView expects them. */
export async function savedViewsFor(hub: Hub, tableKey: string) {
  const views = await hub.load("savedViews");
  return views
    .filter((view) => view.tableKey === tableKey)
    .map((view) => ({ id: view.id, name: view.name, shared: view.shared, config: view.config, mine: view.userId === hub.user.id }));
}

/**
 * Linked tables this person may add to straight from a dropdown. Only
 * Leadership adds a client (Employees have no Business access); the team can
 * add locations and contacts.
 */
export function creatableTablesFor(hub: Hub): TableName[] {
  return hub.isLeadership ? ["clients", "locations", "contacts"] : hub.isStaff ? ["locations", "contacts"] : [];
}

/** Rows as plain objects for client components. */
export function plain<T>(rows: T[]): Record<string, unknown>[] {
  return rows as unknown as Record<string, unknown>[];
}
