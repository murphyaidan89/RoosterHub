import { toDb } from "./mapping";
import { TABLE_NAMES, sqlTableName } from "./registry";
import { buildSeed } from "./seed";

/** The starting records as Postgres rows, keyed by SQL table name (for public.hub_reseed). */
export function seedPayload(now = new Date()) {
  const data = buildSeed(now);
  const payload: Record<string, Record<string, unknown>[]> = {};
  for (const table of TABLE_NAMES) {
    if (table === "profiles") continue;
    payload[sqlTableName(table)] = (data[table] as Record<string, unknown>[]).map((row) => toDb(table, row));
  }
  return payload;
}
