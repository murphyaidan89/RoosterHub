import type { HubStore } from "./store";
import { titleCaseFields } from "@/lib/text/title-case";

/**
 * Keeps names, projects and tasks in title case however they're written:
 * typed in a grid, made by New Project, synced from Monday or drafted by an
 * agent. Wraps the store so every write path is covered.
 */
export function withTitleCase(store: HubStore): HubStore {
  const tidy = <T,>(table: string, value: T): T => titleCaseFields(table, value as Record<string, unknown>) as T;
  return {
    ...store,
    list: (viewer, table) => store.list(viewer, table),
    get: (viewer, table, id) => store.get(viewer, table, id),
    remove: (actor, table, id) => store.remove(actor, table, id),
    reset: (actor) => store.reset(actor),
    systemList: (table) => store.systemList(table),
    insert: (actor, table, values) => store.insert(actor, table, tidy(table, values)),
    insertMany: (actor, table, values) => store.insertMany(actor, table, values.map((value) => tidy(table, value))),
    update: (actor, table, id, patch) => store.update(actor, table, id, tidy(table, patch)),
    systemInsert: (actor, table, values) => store.systemInsert(actor, table, tidy(table, values)),
    systemUpdate: (actor, table, id, patch) => store.systemUpdate(actor, table, id, tidy(table, patch)),
  };
}
