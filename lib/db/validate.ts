import { z } from "zod";

import { currencySchema } from "@/lib/money";
import { REGISTRY, type TableName } from "./registry";

/**
 * Zod schemas for every column, built from the registry, so every write from
 * the browser is checked (CLAUDE.md: Zod for every input).
 */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date");

function schemaFor(type: string): z.ZodType {
  const nullable = type.endsWith("?");
  const base = type.replace("?", "");
  let schema: z.ZodType;
  if (base === "text" || base === "app_role" || base === "user" || base.startsWith("ref:")) schema = z.string().max(20000);
  else if (base === "int") schema = z.number().int();
  else if (base === "float") schema = z.number();
  else if (base === "bool") schema = z.boolean();
  else if (base === "date") schema = isoDate;
  else if (base === "timestamptz") schema = z.string().min(10);
  else if (base === "text[]") schema = z.array(z.string().max(2000)).max(200);
  else if (base === "date[]") schema = z.array(isoDate).max(200);
  else if (base === "money") schema = z.object({ amountCents: z.number().int(), currency: currencySchema });
  else schema = z.unknown();
  return nullable ? schema.nullable() : schema;
}

export function validatePatch(table: TableName, patch: Record<string, unknown>): Record<string, unknown> {
  const columns = REGISTRY[table].columns as Record<string, string>;
  const shape: Record<string, z.ZodType> = {};
  for (const key of Object.keys(patch)) {
    if (!(key in columns)) throw new Error(`Unknown field ${key}`);
    shape[key] = schemaFor(columns[key]);
  }
  return z.object(shape).strict().parse(patch);
}

export function validateNew(table: TableName, values: Record<string, unknown>): Record<string, unknown> {
  const columns = REGISTRY[table].columns as Record<string, string>;
  const shape: Record<string, z.ZodType> = {};
  for (const [key, type] of Object.entries(columns)) {
    const schema = schemaFor(type);
    shape[key] = type.endsWith("?") ? schema.optional().transform((value) => value ?? null) : schema;
  }
  return z.object(shape).strict().parse(values);
}

/** Sensible empty values for a new row's missing columns. */
export function blankRow(table: TableName): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(REGISTRY[table].columns as Record<string, string>)) {
    if (type.endsWith("?")) out[key] = null;
    else if (type === "text") out[key] = "";
    else if (type === "int" || type === "float") out[key] = 0;
    else if (type === "bool") out[key] = false;
    else if (type.endsWith("[]")) out[key] = [];
    else if (type === "json") out[key] = {};
    else if (type === "money") out[key] = { amountCents: 0, currency: "EUR" };
  }
  return out;
}
