"use server";

import { revalidatePath } from "next/cache";

import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { budgetFromEstimate } from "@/lib/budget/sync";

import { createProject } from "./projects";

type Result = { ok: true; message: string; id?: string } | { ok: false; error: string };

async function leader() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership") throw new PermissionError("Estimates are for Leadership & Ops.");
  return { user, actor };
}

/** Recomputes totals and the client-safe summary lines from the estimate's lines. */
export async function recalcEstimate(estimateId: string): Promise<Result> {
  try {
    const { actor } = await leader();
    const store = getStore();
    const estimate = await store.get(actor.viewer, "estimates", estimateId);
    if (!estimate) throw new Error("Estimate not found.");
    const lines = (await store.list(actor.viewer, "estimateLines")).filter((row) => row.estimateId === estimateId);
    const markup = 1 + estimate.markupPct / 100;
    const subtotal = lines.reduce((sum, line) => sum + Math.round(line.unitSell.amountCents * markup) * line.quantity, 0);
    await store.update(actor, "estimates", estimateId, {
      subtotal: { amountCents: subtotal, currency: estimate.currency },
      total: { amountCents: Math.round(subtotal * (1 + estimate.vatRatePct / 100)), currency: estimate.currency },
      summaryLines: lines.map((line) => ({ description: line.description, quantity: line.quantity, unit: line.unit, total: { amountCents: Math.round(line.unitSell.amountCents * markup) * line.quantity, currency: estimate.currency } })),
    });
    revalidatePath("/sales", "layout");
    return { ok: true, message: `Totals updated: ${formatMoney(subtotal, estimate.currency)} before VAT.` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}

/** Queues the estimate for sending: a person still approves the email in Approvals. */
export async function queueEstimate(estimateId: string): Promise<Result> {
  try {
    const { user, actor } = await leader();
    const recalculated = await recalcEstimate(estimateId);
    if (!recalculated.ok) return recalculated;
    const store = getStore();
    const estimate = (await store.get(actor.viewer, "estimates", estimateId))!;
    const client = await store.get(actor.viewer, "clients", estimate.clientId);
    const contact = (await store.list(actor.viewer, "contacts")).find((row) => row.clientId === estimate.clientId && row.email);
    const message = `Hi ${contact?.name.split(" ")[0] ?? "there"},\n\nPlease find our estimate ${estimate.number} for ${estimate.title}: ${formatMoney(estimate.total.amountCents, estimate.currency)} including VAT. You can approve it in your portal or reply with any questions.\n\nBest,\n${user.fullName}`;
    await store.insert(actor, "approvals", {
      agent: null,
      runId: null,
      kind: "estimate",
      title: `Send estimate ${estimate.number} to ${client?.name ?? "the client"}`,
      summary: `${estimate.summaryLines.length} lines, ${formatMoney(estimate.total.amountCents, estimate.currency)} including VAT.`,
      payload: { estimateId, to: contact?.email ?? "", subject: `Estimate ${estimate.number}`, message },
      recordTable: "estimates",
      recordId: estimateId,
      projectId: estimate.projectId,
      audience: "leadership",
      assigneeId: user.id,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      aiGenerated: false,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Ready to send. Approve it in Approvals (a second pair of eyes is welcome)." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}

/** Client approves an estimate in their portal. */
export async function approveEstimate(estimateId: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    const store = getStore();
    const estimate = await store.get(actor.viewer, "estimates", estimateId);
    if (!estimate) throw new Error("Estimate not found.");
    if (estimate.status !== "sent") throw new Error("This estimate isn't waiting for approval.");
    await store.update(actor, "estimates", estimateId, { status: "approved", approvedOn: new Date().toISOString().slice(0, 10) });
    const leaders = (await store.systemList("profiles")).filter((row) => row.role === "leadership");
    for (const leaderRow of leaders) {
      await store.systemInsert(actor, "notifications", { userId: leaderRow.id, kind: "approval", title: `${user.fullName} approved estimate ${estimate.number}`, body: estimate.title, href: `/sales/estimates/${estimateId}`, readAt: null, aiGenerated: false });
    }
    revalidatePath("/", "layout");
    return { ok: true, message: "Approved. Thank you! We'll be in touch to lock in dates." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}

/**
 * "Won" on a lead: makes the project from what the lead already holds (client,
 * template and tier, brief, shoot dates and price from its estimate), puts the
 * approved estimate's lines on the Budget tab, sets up the billing schedule
 * (deposit and final), and marks the lead won. Raising the deposit invoice
 * stays a person's step on Finance. Leadership only.
 */
export async function winLead(leadId: string): Promise<Result> {
  try {
    const { actor } = await leader();
    const store = getStore();
    const lead = await store.get(actor.viewer, "leads", leadId);
    if (!lead) throw new Error("Lead not found.");
    if (lead.projectId) return { ok: true, message: "This lead already has its project.", id: lead.projectId };
    if (!lead.clientId) throw new Error("Choose the client on this lead first (add them under Clients if they're new).");
    const estimates = (await store.list(actor.viewer, "estimates")).filter((row) => row.leadId === lead.id);
    const estimate = estimates.find((row) => row.status === "approved") ?? estimates.sort((a, b) => b.version - a.version)[0];
    const today = new Date().toISOString().slice(0, 10);
    const later = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    const dates = estimate?.shootDates?.filter((date) => date >= today).length ? estimate.shootDates.filter((date) => date >= today) : [lead.expectedStart && lead.expectedStart >= today ? lead.expectedStart : later(28)];
    const price = estimate ? estimate.subtotal : lead.value;

    const created = await createProject({
      name: lead.name,
      clientId: lead.clientId,
      template: lead.template ?? "other",
      tier: (lead.tier as "birdie" | "eagle" | "albatross" | null) ?? null,
      producerId: lead.ownerId ?? null,
      locationId: null,
      newPlace: null,
      shootDates: dates.slice(0, 10),
      backupDate: null,
      outdoor: true,
      summary: lead.brief?.slice(0, 2000) ?? null,
      budget: price.amountCents > 0 ? price.amountCents / 100 : null,
    });
    if (!created.ok) throw new Error(created.error);

    if (estimate) {
      const lines = (await store.list(actor.viewer, "estimateLines")).filter((row) => row.estimateId === estimate.id);
      await budgetFromEstimate(store, actor, created.id, lines, price.amountCents > 0 ? price : null).catch((error) => console.error("Budget from estimate failed", error));
      await store.update(actor, "estimates", estimate.id, { projectId: created.id });
    }
    await store.update(actor, "leads", lead.id, { stage: "won", probability: 100, projectId: created.id });
    revalidatePath("/", "layout");
    return { ok: true, message: `Won. ${created.message}`, id: created.id };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}
