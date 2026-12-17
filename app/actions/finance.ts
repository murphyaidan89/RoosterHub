"use server";

import { revalidatePath } from "next/cache";

import { getXeroAdapter } from "@/integrations/xero";
import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { projectTitle } from "@/lib/projects/code";

type Result = { ok: true; message: string } | { ok: false; error: string };

/** Raises the invoice for a billing milestone (in Xero when connected) and links it. */
export async function raiseMilestoneInvoice(milestoneId: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership") throw new PermissionError("Invoices are for Leadership & Ops.");
    const store = getStore();
    const milestone = await store.get(actor.viewer, "billingMilestones", milestoneId);
    if (!milestone) throw new Error("Milestone not found.");
    if (milestone.invoiceId) throw new Error("This milestone already has an invoice.");
    const project = await store.get(actor.viewer, "projects", milestone.projectId);
    if (!project) throw new Error("Project not found.");
    const client = await store.get(actor.viewer, "clients", project.clientId);
    const invoices = await store.list(actor.viewer, "invoices");
    const next = Math.max(1000, ...invoices.map((row) => Number(row.number.replace(/\D/g, "")) || 0)) + 1;
    const number = `MAV-${next}`;
    const issued = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + (client?.paymentTermsDays ?? 30) * 86400000).toISOString().slice(0, 10);
    const xero = await getXeroAdapter();
    const vatRatePct = milestone.amount.currency === "GBP" ? 20 : 23;
    const { accountingId } = await xero.raiseInvoice({
      number,
      contactName: client?.name ?? project.name,
      description: `${projectTitle(project)}: ${milestone.label}`,
      reference: project.code,
      amountCents: milestone.amount.amountCents,
      currency: milestone.amount.currency,
      issued,
      due,
      vatRatePct,
    });
    const invoice = await store.insert(actor, "invoices", {
      number,
      clientId: project.clientId,
      projectId: project.id,
      kind: milestone.kind,
      amount: milestone.amount,
      vatRatePct,
      issued,
      due,
      status: "issued",
      paidOn: null,
      accountingId,
      lastReminderOn: null,
    });
    await store.update(actor, "billingMilestones", milestoneId, { status: "raised", invoiceId: invoice.id });
    revalidatePath("/finance", "layout");
    return { ok: true, message: `${number} raised${xero.live ? " in Xero as a draft (approve it there to send)" : ""} and visible in the client's portal.` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}

export async function markInvoicePaid(invoiceId: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership") throw new PermissionError("Invoices are for Leadership & Ops.");
    await getStore().update(actor, "invoices", invoiceId, { status: "paid", paidOn: new Date().toISOString().slice(0, 10) });
    revalidatePath("/finance", "layout");
    return { ok: true, message: "Marked as paid." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}
