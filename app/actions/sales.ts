"use server";

import { revalidatePath } from "next/cache";

import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { formatMoney } from "@/lib/money";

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
