import { REGISTRY, snake, type TableName } from "./registry";

/**
 * Converts rows between the app (camelCase, Money objects) and Postgres
 * (snake_case, <name>_cents + <name>_currency), driven by the registry.
 */
const AUDIT = { id: "id", createdAt: "created_at", updatedAt: "updated_at", createdBy: "created_by", updatedBy: "updated_by", actorType: "actor_type" };

export function toDb(table: TableName, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [field, column] of Object.entries(AUDIT)) if (field in row) out[column] = row[field];
  for (const [field, type] of Object.entries(REGISTRY[table].columns)) {
    if (!(field in row)) continue;
    const value = row[field];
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
