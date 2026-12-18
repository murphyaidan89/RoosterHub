"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { currentActor } from "@/lib/auth/actor";
import { budgetSheetReady } from "@/lib/budget/ready";
import { lineEstimateCents, sectionOf } from "@/lib/budget/sheet";
import { projectCurrency, startBudgetSheet, syncProjectFinancials } from "@/lib/budget/sync";
import { getStore, PermissionError } from "@/lib/db";
import { BUDGET_SECTIONS, type BudgetLine } from "@/lib/db/types";

/**
 * The Budget tab's sheet: add, change and remove lines, set the production
 * fee and insurance, and fill an empty sheet from the package. Leadership
 * only (the store's row-level rules say so too). Every change re-totals the
 * project's financials so the rest of the hub shows the new figures.
 */
type Result<T = undefined> = { ok: true; message: string; data?: T } | { ok: false; error: string };

const cents = z.number().int().min(0).max(100_000_000_00);
const qty = z.number().min(0).max(1_000_000).nullable();
const label = z.string().trim().max(40).nullable();

const linePatch = z
  .object({
    description: z.string().trim().min(1, "Give the line a name").max(200),
    category: z.enum(BUDGET_SECTIONS),
    units: qty,
    unitLabel: label,
    time: qty,
    timeLabel: label,
    /** Cents per unit per time; null makes the estimate a lump sum. */
    rate: cents.nullable(),
    /** A lump-sum estimate in cents. Clears the rate. */
    estimate: cents,
    actual: cents,
    notes: z.string().trim().max(2000).nullable(),
    /** Every cost for the line is in: the forecast uses the actual from here on. */
    final: z.boolean().nullable(),
  })
  .partial()
  .strict();

export type BudgetLinePatch = z.input<typeof linePatch>;

async function leadership() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership") throw new PermissionError("Only Leadership & Ops can change budgets.");
  if (!(await budgetSheetReady())) throw new Error("The budget sheet needs a one-off database update first (see the note on the Budget tab).");
  return { actor, store: getStore() };
}

function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof z.ZodError) return { ok: false, error: error.issues.map((issue) => issue.message).join(", ") };
  return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
}

const done = (projectId: string, message: string) => {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/", "layout");
  return message;
};

export async function saveBudgetLine(id: string, input: BudgetLinePatch): Promise<Result> {
  try {
    const { actor, store } = await leadership();
    const patch = linePatch.parse(input);
    const line = await store.get(actor.viewer, "budgetLines", z.string().min(1).parse(id));
    if (!line) throw new Error("That line no longer exists.");
    const currency = line.estimate.currency;
    const money = (amountCents: number) => ({ amountCents, currency });
    const next: Partial<BudgetLine> = {};
    if (patch.description !== undefined) next.description = patch.description;
    if (patch.category !== undefined) next.category = patch.category;
    if (patch.unitLabel !== undefined) next.unitLabel = patch.unitLabel;
    if (patch.timeLabel !== undefined) next.timeLabel = patch.timeLabel;
    if (patch.notes !== undefined) next.notes = patch.notes || null;
    if (patch.final !== undefined) next.final = patch.final;
    if (patch.actual !== undefined) next.actual = money(patch.actual);
    if (patch.units !== undefined) next.units = patch.units;
    if (patch.time !== undefined) next.time = patch.time;
    if (patch.rate !== undefined) next.rate = patch.rate === null ? null : money(patch.rate);
    if (patch.estimate !== undefined) {
      next.estimate = money(patch.estimate);
      next.rate = null;
    } else if (patch.units !== undefined || patch.time !== undefined || patch.rate !== undefined) {
      const rate = next.rate !== undefined ? next.rate : line.rate;
      if (rate) next.estimate = money(lineEstimateCents(next.units !== undefined ? next.units : line.units, next.time !== undefined ? next.time : line.time, rate.amountCents));
    }
    await store.update(actor, "budgetLines", line.id, next);
    if (next.estimate || next.actual || next.final !== undefined) await syncProjectFinancials(store, actor, line.projectId);
    return { ok: true, message: done(line.projectId, "Saved.") };
  } catch (error) {
    return fail(error);
  }
}

export async function addBudgetLine(projectId: string, section: string, description = "New line"): Promise<Result<{ id: string }>> {
  try {
    const { actor, store } = await leadership();
    const category = z.enum(BUDGET_SECTIONS).parse(section);
    const lines = (await store.list(actor.viewer, "budgetLines")).filter((row) => row.projectId === projectId);
    if (!(await store.get(actor.viewer, "projects", projectId))) throw new Error("Project not found.");
    const currency = lines[0]?.estimate.currency ?? (await projectCurrency(store, actor, projectId));
    const zero = { amountCents: 0, currency };
    const last = Math.max(0, ...lines.filter((row) => sectionOf(row.category) === category).map((row) => row.sortOrder ?? 0), ...lines.map((row) => row.sortOrder ?? 0));
    const created = await store.insert(actor, "budgetLines", {
      projectId,
      category,
      description: z.string().trim().min(1).max(200).parse(description),
      estimate: zero,
      actual: zero,
      sortOrder: last + 10,
      units: 1,
      unitLabel: null,
      time: 1,
      timeLabel: "days",
      rate: zero,
      notes: null,
    });
    return { ok: true, message: done(projectId, "Line added."), data: { id: created.id } };
  } catch (error) {
    return fail(error);
  }
}

export async function removeBudgetLine(id: string): Promise<Result> {
  try {
    const { actor, store } = await leadership();
    const line = await store.get(actor.viewer, "budgetLines", z.string().min(1).parse(id));
    if (!line) return { ok: true, message: "Already removed." };
    await store.remove(actor, "budgetLines", line.id);
    await syncProjectFinancials(store, actor, line.projectId);
    return { ok: true, message: done(line.projectId, "Line removed.") };
  } catch (error) {
    return fail(error);
  }
}

const markupSchema = z.object({ feePct: z.number().min(0).max(500).nullable(), insurancePct: z.number().min(0).max(100).nullable() }).partial().strict();

export async function setBudgetMarkups(projectId: string, input: z.input<typeof markupSchema>): Promise<Result> {
  try {
    const { actor, store } = await leadership();
    const patch = markupSchema.parse(input);
    const fin = (await store.list(actor.viewer, "projectFinancials")).find((row) => row.projectId === projectId);
    if (fin) await store.update(actor, "projectFinancials", fin.id, patch);
    else {
      const zero = { amountCents: 0, currency: await projectCurrency(store, actor, projectId) };
      await store.insert(actor, "projectFinancials", { projectId, budget: zero, actualCost: zero, forecastCost: zero, feePct: patch.feePct ?? null, insurancePct: patch.insurancePct ?? null });
    }
    await syncProjectFinancials(store, actor, projectId);
    return { ok: true, message: done(projectId, "Saved.") };
  } catch (error) {
    return fail(error);
  }
}

/** Fills an empty sheet with the standard lines for the project's package. */
export async function startBudget(projectId: string): Promise<Result> {
  try {
    const { actor, store } = await leadership();
    const project = await store.get(actor.viewer, "projects", projectId);
    if (!project) throw new Error("Project not found.");
    const existing = (await store.list(actor.viewer, "budgetLines")).filter((row) => row.projectId === projectId);
    if (existing.length) return { ok: false, error: "This budget already has lines." };
    const [packages, shootDays, deliverables, financials] = await Promise.all([
      store.list(actor.viewer, "packages"),
      store.list(actor.viewer, "shootDays"),
      store.list(actor.viewer, "deliverables"),
      store.list(actor.viewer, "projectFinancials"),
    ]);
    const pack = project.tier ? packages.find((row) => row.template === project.template && row.tier === project.tier) : undefined;
    const fin = financials.find((row) => row.projectId === projectId);
    const count = await startBudgetSheet(store, actor, {
      projectId,
      pack,
      shootDays: shootDays.filter((row) => row.projectId === projectId).length,
      deliverables: deliverables.filter((row) => row.projectId === projectId).length,
      agreed: fin && fin.budget.amountCents > 0 ? fin.budget : null,
    });
    return { ok: true, message: done(projectId, `Added ${count} lines. Change any figure to suit.`) };
  } catch (error) {
    return fail(error);
  }
}
