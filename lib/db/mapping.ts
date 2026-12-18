import { LATE_COLUMNS, REGISTRY, snake, type TableName } from "./registry";

/**
 * Converts rows between the app (camelCase, Money objects) and Postgres
 * (snake_case, <name>_cents + <name>_currency), driven by the registry.
 */
const AUDIT = { id: "id", createdAt: "created_at", updatedAt: "updated_at", createdBy: "created_by", updatedBy: "updated_by", actorType: "actor_type" };

export function toDb(table: TableName, row: Record<string, unknown>, mode: "insert" | "update" = "insert"): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [field, column] of Object.entries(AUDIT)) if (field in row) out[column] = row[field];
  for (const [field, type] of Object.entries(REGISTRY[table].columns)) {
    if (!(field in row)) continue;
    const value = row[field];
    // Not sent when empty on a new row, so writes work before the patch adding the column
    // has run. An update that clears it (restoring an archived project) still sends the null.
    if ((value === undefined || (value === null && mode === "insert")) && LATE_COLUMNS[table]?.includes(field)) continue;
    if (type.startsWith("money")) {
      const money = value as { amountCents: number; currency: string } | null;
      out[`${snake(field)}_cents`] = money?.amountCents ?? null;
      out[`${snake(field)}_currency`] = money?.currency ?? null;
    } else {
      out[snake(field)] = value;
    }
  }
  return out;
}

export function fromDb<T>(table: TableName, row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [field, column] of Object.entries(AUDIT)) out[field] = row[column];
  for (const [field, type] of Object.entries(REGISTRY[table].columns)) {
    if (type.startsWith("money")) {
      const cents = row[`${snake(field)}_cents`];
      out[field] = cents === null || cents === undefined ? null : { amountCents: Number(cents), currency: row[`${snake(field)}_currency`] ?? "EUR" };
    } else if (type.startsWith("float") || type.startsWith("int")) {
      const value = row[snake(field)];
      out[field] = value === null || value === undefined ? null : Number(value);
    } else {
      out[field] = row[snake(field)] ?? null;
    }
  }
  return out as T;
}

/** The payload without the late columns (see LATE_COLUMNS), for a retry on a database that lacks them. */
export function withoutLateColumns(table: TableName, payload: Record<string, unknown>): Record<string, unknown> {
  const late = new Set((LATE_COLUMNS[table] ?? []).map(snake));
  return Object.fromEntries(Object.entries(payload).filter(([column]) => !late.has(column)));
}

/** Postgres/PostgREST saying a column isn't there (the patch hasn't run). */
export function isMissingColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  return Boolean(error && (error.code === "PGRST204" || error.code === "42703" || /column .* does not exist|could not find the .* column/i.test(error.message ?? "")));
}
