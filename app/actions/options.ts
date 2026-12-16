"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { withCoordinates } from "@/lib/places/coordinates";
import type { TableName } from "@/lib/db/registry";
import { EXTENDABLE_SETS, isExtendable, optionsFor, slugForOption, type CustomOption, type OptionSet, type Tone } from "@/lib/labels";

/**
 * "+ Add" from any dropdown: a new option in a status-style list, or a new
 * linked record (a client, a location, a contact) made from just its name.
 * Runs as the signed-in person, so the store's access rules still decide
 * (only Leadership can add a client, for example).
 */
type Result<T> = { ok: true; data: T } | { ok: false; error: string };

function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof PermissionError) return { ok: false, error: error.message };
  if (error instanceof z.ZodError) return { ok: false, error: error.issues.map((issue) => issue.message).join(", ") };
  return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
}

const optionSchema = z.object({
  set: z.enum(EXTENDABLE_SETS),
  label: z.string().trim().min(1, "Type a name first").max(60, "Keep it under 60 characters"),
  tone: z.enum(["neutral", "good", "warn", "bad", "muted", "info", "accent"]).default("neutral"),
});

export async function createOption(input: z.input<typeof optionSchema>): Promise<Result<CustomOption>> {
  try {
    const { actor } = await currentActor();
    const parsed = optionSchema.parse(input);
    if (!isExtendable(parsed.set)) throw new PermissionError("That list can't be added to.");
    const store = getStore();
    const existing = optionsFor(parsed.set as OptionSet);
    const sameLabel = existing.find((option) => option.label.toLowerCase() === parsed.label.toLowerCase());
    if (sameLabel) return { ok: true, data: { optionSet: parsed.set, value: sameLabel.value, label: sameLabel.label, tone: (sameLabel.tone ?? "neutral") as Tone, position: 0 } };
    let value = slugForOption(parsed.label);
    while (existing.some((option) => option.value === value)) value = `${value}_2`;
    const rows = await store.list(actor.viewer, "customOptions");
    const row = await store.insert(actor, "customOptions", {
      optionSet: parsed.set,
      value,
      label: parsed.label,
      tone: parsed.tone,
      position: rows.filter((candidate) => candidate.optionSet === parsed.set).length,
    });
    revalidatePath("/", "layout");
    return { ok: true, data: { optionSet: row.optionSet, value: row.value, label: row.label, tone: row.tone, position: row.position } };
  } catch (error) {
    return fail(error);
  }
}

/** Tables a dropdown can add to by name, and what a bare new row needs. */
const QUICK: Partial<Record<TableName, (name: string, userId: string) => Record<string, unknown>>> = {
  clients: (name, userId) => ({
    name,
    kind: "golf",
    brands: [],
    billingAddress: "",
    paymentTermsDays: 30,
    currency: "EUR",
    accountingId: null,
    ownerId: userId,
    website: null,
    brandKit: null,
    seasonMonth: null,
  }),
  locations: (name) => ({
    name,
    kind: "venue",
    address: "",
    lat: 0,
    lng: 0,
    contactName: null,
    contactPhone: null,
    parking: null,
    reportTo: null,
    rules: null,
    permitNeeded: false,
    what3words: null,
    nearestAe: null,
    notes: null,
  }),
  contacts: (name) => ({ name, clientId: null, company: "", jobTitle: null, email: null, phone: null, kind: "client" }),
};

const quickSchema = z.object({
  table: z.enum(["clients", "locations", "contacts"]),
  name: z.string().trim().min(2, "Type a name first").max(200),
});

export async function quickCreate(input: z.input<typeof quickSchema>): Promise<Result<{ id: string; label: string }>> {
  try {
    const { user, actor } = await currentActor();
    const parsed = quickSchema.parse(input);
    const build = QUICK[parsed.table]!;
    const store = getStore();
    const existing = await store.list(actor.viewer, parsed.table);
    const same = (existing as { id: string; name: string }[]).find((row) => row.name.toLowerCase() === parsed.name.toLowerCase());
    if (same) return { ok: true, data: { id: same.id, label: same.name } };
    const row = (await store.insert(actor, parsed.table, (await withCoordinates(parsed.table, build(parsed.name, user.id) as Record<string, unknown>, "create")) as never)) as { id: string; name: string };
    revalidatePath("/", "layout");
    return { ok: true, data: { id: row.id, label: row.name } };
  } catch (error) {
    return fail(error);
  }
}
