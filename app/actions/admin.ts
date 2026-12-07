"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { agentConfig } from "@/agents";
import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { runBackup } from "@/lib/jobs/backup";

type Result = { ok: true; message: string } | { ok: false; error: string };

async function leader() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership") throw new PermissionError("Admin is for Leadership & Ops.");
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
    const config = agentConfig(agentId);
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
