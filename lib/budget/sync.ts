import "server-only";

import type { Actor, HubStore } from "@/lib/db";
import type { Money, Package } from "@/lib/db/types";
import type { Currency } from "@/lib/money";
import { budgetSheetReady, SHEET_FINANCIAL_FIELDS, SHEET_LINE_FIELDS, withoutFields } from "./ready";
import { DEFAULT_FEE_PCT, DEFAULT_INSURANCE_PCT, feeToMatch, financialsFromSheet, pricedStarterLines, sectionOf, sheetTotals, starterLines } from "./sheet";

/** The currency a project's budget is kept in: its financials', else its client's. */
export async function projectCurrency(store: HubStore, actor: Actor, projectId: string): Promise<Currency> {
  const fin = (await store.list(actor.viewer, "projectFinancials")).find((row) => row.projectId === projectId);
  if (fin) return fin.budget.currency;
  const project = await store.get(actor.viewer, "projects", projectId);
  const client = project ? await store.get(actor.viewer, "clients", project.clientId) : null;
  return client?.currency ?? "EUR";
}

/**
 * Writes the sheet's totals to the project's financials, which every other
 * page reads (overview, Finance → Budget vs actual, Reports, the Leadership
 * home). A project with no lines keeps the figures it had.
 */
export async function syncProjectFinancials(store: HubStore, actor: Actor, projectId: string): Promise<void> {
  const lines = (await store.list(actor.viewer, "budgetLines")).filter((row) => row.projectId === projectId);
  if (!lines.length) return;
  const fin = (await store.list(actor.viewer, "projectFinancials")).find((row) => row.projectId === projectId);
  const currency = fin?.budget.currency ?? lines[0].estimate.currency;
  const totals = sheetTotals(lines, fin?.feePct ?? null, fin?.insurancePct ?? null, currency);
  const figures = financialsFromSheet(totals);
  if (fin) {
    const changed =
      fin.budget.amountCents !== figures.budget.amountCents ||
      fin.actualCost.amountCents !== figures.actualCost.amountCents ||
      fin.forecastCost.amountCents !== figures.forecastCost.amountCents;
    if (changed) await store.update(actor, "projectFinancials", fin.id, figures);
  } else {
    const ready = await budgetSheetReady();
    const row = { projectId, ...figures, feePct: null, insurancePct: null };
    await store.insert(actor, "projectFinancials", (ready ? row : withoutFields(row, SHEET_FINANCIAL_FIELDS)) as never);
  }
}

/**
 * Fills an empty budget sheet with a traditional set of lines for the
 * project's package (crew roles × shoot days, kit, post, travel, music) at
 * rate-card cost, and sets the production fee so the total matches the
 * agreed budget where there is one. Returns how many lines were added.
 */
export async function startBudgetSheet(
  store: HubStore,
  actor: Actor,
  input: { projectId: string; pack: Package | undefined; shootDays: number; deliverables: number; agreed: Money | null },
): Promise<number> {
  const currency = input.agreed?.currency ?? (await projectCurrency(store, actor, input.projectId));
  const card = (await store.list(actor.viewer, "rateCard")).filter((row) => row.active);
  const lookup = (item: string) => card.find((row) => row.item.toLowerCase() === item.toLowerCase())?.cost;
  const lines = pricedStarterLines(
    starterLines({
      shootDays: input.shootDays || input.pack?.shootDays || 1,
      crewRoles: input.pack?.crewRoles ?? [],
      deliverables: input.deliverables,
      premiumMusic: Boolean(input.pack?.extras.some((extra) => /premium music/i.test(extra))),
    }),
    lookup,
    currency,
    input.projectId,
  );
  const ready = await budgetSheetReady();
  await store.insertMany(actor, "budgetLines", (ready ? lines : lines.map((line) => withoutFields(line, SHEET_LINE_FIELDS))) as never);

  const subtotal = lines.reduce((sum, line) => sum + line.estimate.amountCents, 0);
  const feePct = feeToMatch(subtotal, DEFAULT_INSURANCE_PCT, input.agreed?.amountCents ?? 0) ?? DEFAULT_FEE_PCT;
  const fin = (await store.list(actor.viewer, "projectFinancials")).find((row) => row.projectId === input.projectId);
  if (ready) {
    if (fin) await store.update(actor, "projectFinancials", fin.id, { feePct, insurancePct: DEFAULT_INSURANCE_PCT });
    else {
      const zero = { amountCents: 0, currency };
      await store.insert(actor, "projectFinancials", { projectId: input.projectId, budget: zero, actualCost: zero, forecastCost: zero, feePct, insurancePct: DEFAULT_INSURANCE_PCT });
    }
  }
  await syncProjectFinancials(store, actor, input.projectId);
  return lines.length;
}

let legacySettled = false;

/**
 * Budget sheets on projects made before the sheet existed have cost lines
 * but no production fee, so the sheet's total (costs only) disagreed with
 * the agreed price shown on the overview, Finance and Reports. This sets the
 * fee so the sheet's total matches the agreed price (no insurance, as
 * before), then writes the sheet's figures back. Where costs already
 * exceed the agreed price it changes nothing. Leadership only; runs until
 * nothing is left to settle, then stops checking.
 */
export async function settleLegacyBudgetSheets(store: HubStore, actor: Actor): Promise<number> {
  if (legacySettled || actor.viewer.role !== "leadership") return 0;
  if (!(await budgetSheetReady())) return 0;
  const [financials, lines] = await Promise.all([store.list(actor.viewer, "projectFinancials"), store.list(actor.viewer, "budgetLines")]);
  const pending = financials.filter((fin) => fin.feePct == null && fin.insurancePct == null && fin.budget.amountCents > 0 && lines.some((line) => line.projectId === fin.projectId));
  for (const fin of pending) {
    const subtotal = lines.filter((line) => line.projectId === fin.projectId).reduce((sum, line) => sum + line.estimate.amountCents, 0);
    // Costs above the agreed price: leave it for a person to decide, so the agreed price isn't overwritten.
    const feePct = subtotal === fin.budget.amountCents ? 0 : feeToMatch(subtotal, 0, fin.budget.amountCents);
    if (feePct === null) continue;
    await store.update(actor, "projectFinancials", fin.id, { feePct, insurancePct: 0 });
    await syncProjectFinancials(store, actor, fin.projectId);
  }
  // The forecast rule changed on 18/12/2026 (part-spent lines count at their estimate):
  // bring every sheet's figures up to date once.
  for (const projectId of new Set(lines.map((line) => line.projectId))) await syncProjectFinancials(store, actor, projectId);
  legacySettled = true;
  return pending.length;
}

/**
 * Replaces a project's budget lines with the lines of the estimate the client
 * approved (cost price × quantity), then sets the fee so the total matches
 * the agreed price. Used when a lead is won.
 */
export async function budgetFromEstimate(
  store: HubStore,
  actor: Actor,
  projectId: string,
  lines: { category: string; description: string; quantity: number; unit: string; unitCost: Money }[],
  agreed: Money | null,
): Promise<number> {
  if (!lines.length || !(await budgetSheetReady())) return 0;
  const existing = (await store.list(actor.viewer, "budgetLines")).filter((row) => row.projectId === projectId);
  for (const row of existing) await store.remove(actor, "budgetLines", row.id);
  const currency = agreed?.currency ?? lines[0].unitCost.currency;
  await store.insertMany(
    actor,
    "budgetLines",
    lines.map((line, index) => ({
      projectId,
      category: sectionOf(line.category),
      description: line.description,
      units: line.quantity,
      unitLabel: line.unit,
      time: 1,
      timeLabel: null,
      rate: line.unitCost,
      estimate: { amountCents: Math.round(line.unitCost.amountCents * line.quantity), currency },
      actual: { amountCents: 0, currency },
      sortOrder: (index + 1) * 10,
      notes: "From the approved estimate",
      final: null,
    })) as never,
  );
  const subtotal = lines.reduce((sum, line) => sum + Math.round(line.unitCost.amountCents * line.quantity), 0);
  const feePct = feeToMatch(subtotal, DEFAULT_INSURANCE_PCT, agreed?.amountCents ?? 0) ?? DEFAULT_FEE_PCT;
  const fin = (await store.list(actor.viewer, "projectFinancials")).find((row) => row.projectId === projectId);
  if (fin) await store.update(actor, "projectFinancials", fin.id, { feePct, insurancePct: DEFAULT_INSURANCE_PCT });
  await syncProjectFinancials(store, actor, projectId);
  return lines.length;
}
