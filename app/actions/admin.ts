"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { findAgent } from "@/lib/ai/agents";
import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { runBackup } from "@/lib/jobs/backup";
import type { TableName } from "@/lib/db/registry";
import { TITLE_CASE_FIELDS, toTitleCase } from "@/lib/text/title-case";

type Result = { ok: true; message: string } | { ok: false; error: string };

async function leader() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership") throw new PermissionError("Settings are for Leadership & Ops.");
  return { user, actor };
}
const fail = (error: unknown): Result => ({ ok: false, error: error instanceof Error ? error.message : "Something went wrong." });

const settingSchema = z.object({
  paused: z.boolean().optional(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  model: z.string().min(3).max(80).optional(),
  budgetEuro: z.number().min(0).max(10000).optional(),
});

export async function updateAgentSetting(agentId: string, input: z.input<typeof settingSchema>): Promise<Result> {
  try {
    const { actor } = await leader();
    const config = await findAgent(agentId);
    const data = settingSchema.parse(input);
    if (data.level === 3 && config.touchesMoneyOrMessages) throw new Error(`${config.name} sends messages or touches money, so it always drafts for approval (level 2 at most).`);
    const store = getStore();
    const existing = (await store.list(actor.viewer, "agentSettings")).find((row) => row.agent === agentId);
    const patch = {
      ...(data.paused !== undefined ? { paused: data.paused } : {}),
      ...(data.level !== undefined ? { level: data.level } : {}),
      ...(data.model !== undefined ? { model: data.model } : {}),
      ...(data.budgetEuro !== undefined ? { monthlyBudget: { amountCents: Math.round(data.budgetEuro * 100), currency: "EUR" as const } } : {}),
    };
    if (existing) await store.update(actor, "agentSettings", existing.id, patch);
    else
      await store.insert(actor, "agentSettings", {
        agent: agentId,
        paused: false,
        level: config.level,
        model: config.model,
        monthlyBudget: { amountCents: config.monthlyBudgetCents, currency: "EUR" },
        ...patch,
      });
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Saved." };
  } catch (error) {
    return fail(error);
  }
}

export async function backupNow(): Promise<Result> {
  try {
    const { actor } = await leader();
    const backup = await runBackup(actor, "manual");
    revalidatePath("/admin", "layout");
    return { ok: true, message: `Backup done: ${backup.rows.toLocaleString("en-IE")} records across ${backup.tables} tables, checksum ${backup.checksum}.` };
  } catch (error) {
    return fail(error);
  }
}

export async function logRestoreTest(result: "passed" | "failed"): Promise<Result> {
  try {
    const { user, actor } = await leader();
    const store = getStore();
    const latest = (await store.list(actor.viewer, "backups")).filter((row) => row.status === "succeeded").sort((a, b) => b.runAt.localeCompare(a.runAt))[0];
    await store.insert(actor, "restoreTests", { date: new Date().toISOString().slice(0, 10), byName: user.fullName, backupId: latest?.id ?? null, result, note: result === "passed" ? "Restored to a scratch database and spot-checked projects, invoices and crew." : "See the incident notes." });
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Restore test logged." };
  } catch (error) {
    return fail(error);
  }
}

/** Puts every record back to the starting set. Leadership only; the store checks too. */
export async function restoreStartingRecords(): Promise<Result> {
  try {
    const { actor } = await leader();
    await getStore().reset(actor);
    revalidatePath("/", "layout");
    return { ok: true, message: "Starting records restored." };
  } catch (error) {
    return fail(error);
  }
}

/**
 * Puts the names, projects and tasks already in the hub into title case
 * (new ones are cased as they're saved). Leadership only. Each change is
 * logged, so it shows in the record's history.
 */
export async function tidyNamesToTitleCase(): Promise<Result> {
  try {
    const { actor } = await leader();
    const store = getStore();
    let changed = 0;
    let skipped = 0;
    for (const [table, fields] of Object.entries(TITLE_CASE_FIELDS)) {
      const rows = (await store.list(actor.viewer, table as TableName)) as unknown as Record<string, unknown>[];
      for (const row of rows) {
        const patch: Record<string, string> = {};
        for (const field of fields ?? []) {
          const value = row[field];
          if (typeof value === "string" && toTitleCase(value) !== value) patch[field] = toTitleCase(value);
        }
        if (!Object.keys(patch).length) continue;
        try {
          await store.update(actor, table as TableName, String(row.id), patch as never);
          changed++;
        } catch {
          skipped++;
        }
      }
    }
    revalidatePath("/", "layout");
    return { ok: true, message: changed ? `Put ${changed} name${changed === 1 ? "" : "s"} into title case.${skipped ? ` ${skipped} couldn't be changed.` : ""}` : "Everything is already in title case." };
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Custom agents (Settings → Agents → Add agent)                          */
/* ------------------------------------------------------------------ */

const agentSchema = z.object({
  name: z.string().trim().min(2, "Give the agent a name.").max(60),
  purpose: z.string().trim().min(5, "Say in a line what it does.").max(240),
  prompt: z.string().trim().min(20, "Write a few lines of instructions.").max(8000),
  model: z.string().regex(/^xai:[a-z0-9.-]+$/, "Pick a model."),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  tools: z.array(z.enum(["hub.read", "web.search"])).max(5),
  touchesMoneyOrMessages: z.boolean(),
  budgetEuro: z.number().min(0).max(10000),
});

const slugify = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "agent";

export async function createCustomAgent(input: z.input<typeof agentSchema>): Promise<Result & { id?: string }> {
  try {
    const { user, actor } = await leader();
    const data = agentSchema.parse(input);
    // Outbound messages, money and rights are always level 2 at most (CLAUDE.md rule 2).
    const level = data.touchesMoneyOrMessages ? (Math.min(data.level, 2) as 1 | 2) : data.level;
    const store = getStore();
    const taken = new Set((await store.list(actor.viewer, "customAgents")).map((row) => row.agentKey));
    const base = `custom-${slugify(data.name)}`;
    let agentKey = base;
    for (let n = 2; taken.has(agentKey); n++) agentKey = `${base}-${n}`;
    const monthlyBudget = { amountCents: Math.round(data.budgetEuro * 100), currency: "EUR" as const };
    await store.insert(actor, "customAgents", {
      agentKey,
      name: data.name,
      purpose: data.purpose,
      prompt: data.prompt,
      model: data.model,
      level,
      tools: data.tools,
      touchesMoneyOrMessages: data.touchesMoneyOrMessages,
      monthlyBudget,
      owner: user.fullName,
    });
    await store.insert(actor, "agentSettings", { agent: agentKey, paused: false, level, model: data.model, monthlyBudget });
    revalidatePath("/admin", "layout");
    return { ok: true, message: `${data.name} added.`, id: agentKey };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Check the fields and try again." };
    if (error instanceof Error && /custom_agents|customAgents/.test(error.message)) return { ok: false, error: "The database doesn't have the custom agents table yet. Run db/supabase/patches/2026-12-16-custom-agents.sql in the Supabase SQL editor, then try again." };
    return fail(error);
  }
}

export async function removeCustomAgent(agentKey: string): Promise<Result> {
  try {
    const { actor } = await leader();
    const store = getStore();
    const row = (await store.list(actor.viewer, "customAgents")).find((item) => item.agentKey === agentKey);
    if (!row) throw new Error("That agent has already been removed.");
    await store.remove(actor, "customAgents", row.id);
    const setting = (await store.list(actor.viewer, "agentSettings")).find((item) => item.agent === agentKey);
    if (setting) await store.remove(actor, "agentSettings", setting.id);
    revalidatePath("/admin", "layout");
    return { ok: true, message: `${row.name} removed. Its past runs stay in the log.` };
  } catch (error) {
    return fail(error);
  }
}
