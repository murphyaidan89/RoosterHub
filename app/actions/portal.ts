"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { formatMoney } from "@/lib/money";

/**
 * What clients and crew can do in their portals. Every call runs as that
 * person, so the store's access rules (and RLS with Supabase) decide.
 */
type Result = { ok: true; message: string } | { ok: false; error: string };
const fail = (error: unknown): Result => ({
  ok: false,
  error: error instanceof z.ZodError ? error.issues.map((issue) => issue.message).join(". ") : error instanceof Error ? error.message : "Something went wrong.",
});
const list = z.string().transform((value) => value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean));

const briefSchema = z.object({
  title: z.string().trim().min(3, "Give the brief a title"),
  objective: z.string().trim().min(10, "Tell us what you want it to achieve"),
  keyMessages: z.string().trim().default(""),
  audience: z.string().trim().default(""),
  mustHaves: z.string().trim().default(""),
  platforms: list,
  toneWords: list,
  references: list,
  budgetRange: z.string().trim().nullable(),
});

export async function submitBrief(input: z.input<typeof briefSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "client") throw new PermissionError("Briefs come from clients.");
    const data = briefSchema.parse(input);
    const store = getStore();
    const profile = await store.get(actor.viewer, "profiles", user.id);
    await store.insert(actor, "briefs", { ...data, projectId: null, clientId: profile?.clientId ?? null, submittedBy: user.id, status: "new" });
    const leaders = (await store.systemList("profiles")).filter((row) => row.role === "leadership");
    for (const leader of leaders) {
      await store.systemInsert(actor, "notifications", { userId: leader.id, kind: "system", title: `New brief from ${user.company ?? user.fullName}`, body: data.title, href: "/production?tab=briefs", readAt: null, aiGenerated: false });
    }
    revalidatePath("/", "layout");
    return { ok: true, message: "Thanks! We'll come back to you within two working days with ideas and an estimate." };
  } catch (error) {
    return fail(error);
  }
}

export async function respondToHold(bookingId: string, accept: boolean): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    const store = getStore();
    const booking = await store.get(actor.viewer, "crewBookings", bookingId);
    if (!booking) throw new Error("Booking not found.");
    if (booking.status !== "pencil") throw new Error("This hold has already been answered.");
    await store.update(actor, "crewBookings", bookingId, { status: accept ? "confirmed" : "declined" });
    const project = (await store.systemList("projects")).find((row) => row.id === booking.projectId);
    if (project?.producerId) {
      await store.systemInsert(actor, "notifications", { userId: project.producerId, kind: "system", title: `${user.fullName} ${accept ? "confirmed" : "declined"} a hold`, body: `${booking.role} on ${project.name}`, href: `/projects/${project.id}?tab=crew`, readAt: null, aiGenerated: false });
    }
    revalidatePath("/", "layout");
    return { ok: true, message: accept ? "Confirmed. The call sheet follows closer to the day." : "Declined. Thanks for letting us know." };
  } catch (error) {
    return fail(error);
  }
}

export async function confirmCallSheet(confirmationId: string): Promise<Result> {
  try {
    const { actor } = await currentActor();
    const now = new Date().toISOString();
    const store = getStore();
    const row = await store.get(actor.viewer, "callSheetConfirmations", confirmationId);
    if (!row) throw new Error("Call sheet not found.");
    await store.update(actor, "callSheetConfirmations", confirmationId, { openedAt: row.openedAt ?? now, confirmedAt: now });
    revalidatePath("/", "layout");
    return { ok: true, message: "Thanks, you're confirmed." };
  } catch (error) {
    return fail(error);
  }
}

export async function toggleShot(shotId: string, done: boolean): Promise<Result> {
  try {
    const { actor } = await currentActor();
    await getStore().update(actor, "shots", shotId, { done });
    revalidatePath("/portal/crew/deck");
    return { ok: true, message: done ? "Ticked off." : "Unticked." };
  } catch (error) {
    return fail(error);
  }
}

const invoiceSchema = z.object({ bookingId: z.string().min(1, "Choose the job"), reference: z.string().trim().min(2, "Add your invoice number"), euro: z.number().positive("Enter the amount"), description: z.string().trim().max(500).optional() });

export async function submitFreelancerInvoice(input: z.input<typeof invoiceSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "freelance") throw new PermissionError("Only crew submit invoices here.");
    const data = invoiceSchema.parse(input);
    const store = getStore();
    const booking = await store.get(actor.viewer, "crewBookings", data.bookingId);
    if (!booking) throw new Error("Job not found.");
    const amount = { amountCents: Math.round(data.euro * 100), currency: "EUR" as const };
    const invoice = await store.insert(actor, "freelancerInvoices", {
      crewId: booking.crewId,
      projectId: booking.projectId,
      bookingId: booking.id,
      reference: data.reference,
      description: data.description || `${booking.role}`,
      amount,
      submitted: new Date().toISOString().slice(0, 10),
      status: "submitted",
      approvedBy: null,
      paidOn: null,
    });
    const project = (await store.systemList("projects")).find((row) => row.id === booking.projectId);
    await store.systemInsert(actor, "approvals", {
      agent: null,
      runId: null,
      kind: "freelancer_invoice",
      title: `${user.fullName}: invoice ${data.reference}`,
      summary: `${formatMoney(amount.amountCents, "EUR")} for ${booking.role} on ${project?.name ?? "a project"}. Check it against the booked rate before approving.`,
      payload: { freelancerInvoiceId: invoice.id },
      recordTable: "freelancerInvoices",
      recordId: invoice.id,
      projectId: booking.projectId,
      audience: "leadership",
      assigneeId: null,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      aiGenerated: false,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Invoice submitted. You'll see it move to approved and then paid here." };
  } catch (error) {
    return fail(error);
  }
}
