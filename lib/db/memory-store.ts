import { buildPolicyContext } from "./context";
import { canChangeFields, canRead, canWrite, redact, type PolicyContext, type Viewer } from "./policies";
import { REGISTRY, TABLE_NAMES, type Row, type TableName } from "./registry";
import { buildSeed, type SeedData } from "./seed";
import { NotFoundError, PermissionError, type Actor, type HubStore, type NewRow, type Patch } from "./store";
import type { ActivityEntry } from "./types";
import { newProjectCode } from "@/lib/projects/code";

/**
 * The hub's data held in server memory, used when no Supabase project is
 * configured. It starts from the seed (db/seed → lib/db/seed.ts) and keeps
 * changes for the life of the server process. Every read and write goes
 * through lib/db/policies.ts, the twin of the SQL row-level security.
 */

type State = { data: SeedData; seq: number };

const GLOBAL_KEY = Symbol.for("rooster.memory-store");

function state(now: () => Date): State {
  const holder = globalThis as unknown as Record<symbol, State | undefined>;
  if (!holder[GLOBAL_KEY]) holder[GLOBAL_KEY] = { data: buildSeed(now()), seq: 1 };
  return holder[GLOBAL_KEY]!;
}

const clone = <T>(value: T): T => structuredClone(value);

const NOISY_FIELDS = new Set(["updatedAt", "updatedBy", "actorType", "createdAt", "createdBy"]);

function display(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") {
    if ("amountCents" in (value as object)) {
      const money = value as { amountCents: number; currency: string };
      return `${(money.amountCents / 100).toFixed(2)} ${money.currency}`;
    }
    return JSON.stringify(value);
  }
  return String(value);
}

export function projectIdOf(table: TableName, row: Record<string, unknown>): string | null {
  if (table === "projects") return String(row.id);
  return typeof row.projectId === "string" ? row.projectId : null;
}

export function titleOf(table: TableName, row: Record<string, unknown>): string {
  const field = REGISTRY[table].titleField;
  return String(row[field] ?? row.id);
}

export function createMemoryStore(now: () => Date = () => new Date()): HubStore {
  const db = () => state(now).data;

  const context = (viewer: Viewer): PolicyContext =>
    buildPolicyContext(viewer, {
      profiles: db().profiles,
      projects: db().projects,
      crew: db().crew,
      crewBookings: db().crewBookings,
      shootDays: db().shootDays,
      deliverables: db().deliverables,
    });

  const newId = (table: TableName) => {
    const s = state(now);
    s.seq += 1;
    return `${table.slice(0, 3).toLowerCase()}-${Date.now().toString(36)}${s.seq.toString(36)}`;
  };

  const log = (actor: Actor, entry: Omit<ActivityEntry, keyof import("./types").Audit | "actorId" | "actorName">) => {
    const at = now().toISOString();
    db().activityLog.unshift({
      ...entry,
      id: newId("activityLog"),
      actorId: actor.viewer.id,
      actorName: actor.name,
      createdAt: at,
      updatedAt: at,
      createdBy: actor.viewer.id,
      updatedBy: actor.viewer.id,
      actorType: actor.type,
    });
    // Keep memory bounded on long-running servers.
    if (db().activityLog.length > 5000) db().activityLog.length = 5000;
  };

  const rowsOf = <N extends TableName>(table: N) => db()[table] as Row<N>[];

  return {
    kind: "memory",

    async list(viewer, table) {
      const ctx = context(viewer);
      return rowsOf(table)
        .filter((row) => canRead(table, row, ctx))
        .map((row) => clone(redact(table, row, ctx)));
    },

    async get(viewer, table, id) {
      const ctx = context(viewer);
      const row = rowsOf(table).find((candidate) => (candidate as { id: string }).id === id);
      if (!row || !canRead(table, row, ctx)) return null;
      return clone(redact(table, row, ctx));
    },

    async insert(actor, table, values) {
      return insertRow(actor, table, values, true);
    },

    async insertMany(actor, table, values) {
      const rows = [];
      for (const row of values) rows.push(await insertRow(actor, table, row, true));
      return rows;
    },

    async systemInsert(actor, table, values) {
      return insertRow(actor, table, values, false);
    },

    async update(actor, table, id, patch) {
      return updateRow(actor, table, id, patch, true);
    },

    async systemUpdate(actor, table, id, patch) {
      return updateRow(actor, table, id, patch, false);
    },

    async remove(actor, table, id) {
      const ctx = context(actor.viewer);
      const rows = rowsOf(table);
      const index = rows.findIndex((candidate) => (candidate as { id: string }).id === id);
      if (index < 0 || !canRead(table, rows[index], ctx)) throw new NotFoundError();
      if (!canWrite(table, "delete", rows[index], ctx)) throw new PermissionError();
      const [removed] = rows.splice(index, 1);
      const record = removed as unknown as Record<string, unknown>;
      // As the database's foreign keys do: rows that must point here go too,
      // optional links are cleared.
      const follow = (target: TableName, targetId: string) => {
        for (const other of TABLE_NAMES) {
          for (const [field, type] of Object.entries(REGISTRY[other].columns as Record<string, string>)) {
            if (type !== `ref:${target}` && type !== `ref:${target}?`) continue;
            const list = db()[other] as unknown as Record<string, unknown>[];
            for (let i = list.length - 1; i >= 0; i--) {
              if (list[i][field] !== targetId) continue;
              if (type.endsWith("?")) list[i] = { ...list[i], [field]: null };
              else {
                const [gone] = list.splice(i, 1);
                follow(other, String(gone.id));
              }
            }
          }
        }
      };
      follow(table, id);
      log(actor, {
        recordTable: table,
        recordId: id,
        projectId: projectIdOf(table, record),
        action: "deleted",
        field: null,
        oldValue: null,
        newValue: null,
        summary: `${actor.name} deleted ${REGISTRY[table].label.toLowerCase()} “${titleOf(table, record)}”`,
      });
    },

    async reset(actor) {
      if (actor.viewer.role !== "leadership") throw new PermissionError();
      const s = state(now);
      // Settings (e.g. the Drive folder template) are kept, like people.
      const kept = s.data.workspaceSettings;
      s.data = buildSeed(now());
      s.data.workspaceSettings = kept;
      log(actor, {
        recordTable: "profiles",
        recordId: actor.viewer.id,
        projectId: null,
        action: "updated",
        field: null,
        oldValue: null,
        newValue: null,
        summary: `${actor.name} restored the starting records`,
      });
    },

    async systemList(table) {
      return clone(rowsOf(table));
    },
  };

  async function insertRow<N extends TableName>(actor: Actor, table: N, values: NewRow<N>, checked: boolean): Promise<Row<N>> {
      const ctx = context(actor.viewer);
      const at = now().toISOString();
      const row = {
        ...(values as NewRow<typeof table>),
        ...(table === "projects" && !(values as { code?: string | null }).code ? { code: newProjectCode(db().projects.map((p) => p.code), Math.random, now()) } : {}),
        id: values.id ?? newId(table),
        createdAt: at,
        updatedAt: at,
        createdBy: actor.viewer.id,
        updatedBy: actor.viewer.id,
        actorType: actor.type,
      } as unknown as Row<N>;
      if (checked && !canWrite(table, "insert", row, ctx)) throw new PermissionError();
      rowsOf(table).unshift(row);
      const record = row as unknown as Record<string, unknown>;
      log(actor, {
        recordTable: table,
        recordId: String(record.id),
        projectId: projectIdOf(table, record),
        action: "created",
        field: null,
        oldValue: null,
        newValue: null,
        summary: `${actor.name} created ${REGISTRY[table].label.toLowerCase()} “${titleOf(table, record)}”`,
      });
      return clone(row);
    }

  async function updateRow<N extends TableName>(actor: Actor, table: N, id: string, patch: Patch<N>, checked: boolean): Promise<Row<N>> {
      const ctx = context(actor.viewer);
      const rows = rowsOf(table);
      const index = rows.findIndex((candidate) => (candidate as { id: string }).id === id);
      if (index < 0 || (checked && !canRead(table, rows[index], ctx))) throw new NotFoundError();
      const before = rows[index] as unknown as Record<string, unknown>;
      const after = {
        ...before,
        ...(patch as object),
        id,
        updatedAt: now().toISOString(),
        updatedBy: actor.viewer.id,
        actorType: actor.type,
      } as unknown as Row<N>;
      if (
        checked && (!canWrite(table, "update", rows[index], ctx) ||
        !canWrite(table, "update", after, ctx) ||
        !canChangeFields(table, Object.keys(patch as object), ctx))
      ) {
        throw new PermissionError();
      }
      rows[index] = after;
      for (const [field, value] of Object.entries(patch as object)) {
        if (NOISY_FIELDS.has(field)) continue;
        const oldValue = display(before[field]);
        const newValue = display(value);
        if (oldValue === newValue) continue;
        log(actor, {
          recordTable: table,
          recordId: id,
          projectId: projectIdOf(table, after as unknown as Record<string, unknown>),
          action: "updated",
          field,
          oldValue,
          newValue,
          summary: `${actor.name} changed ${field} on “${titleOf(table, before)}”`,
        });
      }
      return clone(after);
    }
}

/** For tests: forget the in-memory data so the next read starts from the seed. */
export function resetMemoryStoreForTests() {
  const holder = globalThis as unknown as Record<symbol, State | undefined>;
  holder[GLOBAL_KEY] = undefined;
}

export const ALL_TABLES = TABLE_NAMES;
