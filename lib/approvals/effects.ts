import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import { getEmailAdapter, withAiFooter, type Attachment, type EmailAdapter, type SendResult } from "@/integrations/email";
import { getStore } from "@/lib/db";
import { callSheetAttachment } from "@/lib/production/call-sheet-files";
import type { Actor } from "@/lib/db/store";
import type { Approval } from "@/lib/db/types";

/**
 * What happens when a person approves something an agent drafted. Each kind
 * does exactly the change the card described, as the approver, and logs it.
 */
const today = () => new Date().toISOString().slice(0, 10);

async function notifyCrew(actor: Actor, crewIds: string[], title: string, body: string, href: string) {
  const store = getStore();
  const crew = await store.systemList("crew");
  for (const member of crew.filter((row) => crewIds.includes(row.id) && row.userId)) {
    await store.systemInsert(actor, "notifications", { userId: member.userId!, kind: "reminder", title, body, href, readAt: null, aiGenerated: false });
  }
}

/**
 * How an approved email leaves the hub: sent (Resend, or the mock), or saved
 * as a draft in the approver's own Gmail for them to check and send there.
 */
export type ApplyOptions = { mailer?: EmailAdapter };

const mailerScope = new AsyncLocalStorage<EmailAdapter>();
const mailer = () => mailerScope.getStore() ?? getEmailAdapter();

async function sendEmail(approval: Approval, fallbackTo: string[], body?: string, attachments?: Attachment[]) {
  const payload = approval.payload as { to?: string | string[]; subject?: string; message?: string };
  const to = payload.to ? (Array.isArray(payload.to) ? payload.to : [payload.to]) : fallbackTo;
  return mailer().send(withAiFooter({ to, subject: payload.subject ?? approval.title, body: body ?? payload.message ?? approval.summary, aiDrafted: approval.aiGenerated, attachments }));
}

/** For approvals that change records first: a failed email is reported, not thrown, so the change isn't half-undone. */
async function softSend(approval: Approval, fallbackTo: string[], body?: string, attachments?: Attachment[]): Promise<SendResult & { error?: string }> {
  try {
    return await sendEmail(approval, fallbackTo, body, attachments);
  } catch (error) {
    return { id: "failed", provider: mailer().provider ?? "resend", error: error instanceof Error ? error.message : "The email didn't send." };
  }
}

/** One line on where an email went, for the approval toast. */
function sentLine(result: SendResult & { error?: string }, fallback: string): string {
  if (result.error) return result.error.replace("Nothing was changed.", result.provider === "gmail" ? "Write it in Gmail by hand." : "Send it by hand.");
  if (result.provider === "gmail") return result.mock ? "Saved as a Gmail draft (sample mode: connect Google to see it in your Gmail)." : "Saved in your Gmail drafts. Open Gmail to check it and press Send.";
  if (result.provider === "mock") return fallback;
  if (result.skipped?.length && result.id.startsWith("skipped")) return "No real email address on file, so nothing was emailed. It's logged on the record.";
  return `Emailed${result.skipped?.length ? ` (skipped ${result.skipped.length} without a real address)` : ""}.`;
}

async function crewEmails(crewIds: string[]): Promise<string[]> {
  const crew = await getStore().systemList("crew");
  return crew.filter((row) => crewIds.includes(row.id) && row.email).map((row) => row.email!);
}

async function clientEmails(projectId: string): Promise<string[]> {
  const store = getStore();
  const project = (await store.systemList("projects")).find((row) => row.id === projectId);
  if (!project) return [];
  return (await store.systemList("contacts")).filter((row) => row.clientId === project.clientId && row.email).map((row) => row.email!);
}

export async function applyApproval(approval: Approval, actor: Actor, options: ApplyOptions = {}): Promise<string> {
  return options.mailer ? mailerScope.run(options.mailer, () => apply(approval, actor)) : apply(approval, actor);
}

async function apply(approval: Approval, actor: Actor): Promise<string> {
  const store = getStore();
  const p = approval.payload as Record<string, unknown>;

  switch (approval.kind) {
    case "move_shoot": {
      const shootDayId = String(p.shootDayId);
      const newDate = String(p.newDate);
      const shoot = (await store.systemList("shootDays")).find((row) => row.id === shootDayId);
      if (!shoot) throw new Error("That shoot day no longer exists.");
      await store.update(actor, "shootDays", shootDayId, {
        date: newDate,
        backupDate: null,
        status: "moved",
        weatherRisk: "clear",
        callSheet: shoot.callSheet === "not_started" ? "not_started" : "draft",
        notes: `${shoot.notes ? `${shoot.notes}\n` : ""}Moved from ${shoot.date} after the weather check.`,
      });
      const bookings = (await store.systemList("crewBookings")).filter((row) => row.shootDayId === shootDayId);
      for (const booking of bookings) {
        if (booking.backup) await store.update(actor, "crewBookings", booking.id, { status: "confirmed", backup: false, holdExpires: null });
        else await store.update(actor, "crewBookings", booking.id, { status: "released" });
      }
      const sheets = (await store.systemList("callSheets")).filter((row) => row.shootDayId === shootDayId);
      for (const sheet of sheets) await store.update(actor, "callSheets", sheet.id, { version: sheet.version + 1, status: "draft", sentAt: null, notes: `v${sheet.version + 1}: moved to the backup date.` });
      for (const check of (await store.systemList("weatherChecks")).filter((row) => row.shootDayId === shootDayId && row.action === "alerted")) {
        await store.update(actor, "weatherChecks", check.id, { action: "moved" });
      }
      const project = (await store.systemList("projects")).find((row) => row.id === shoot.projectId);
      if (project && project.nextMilestone.startsWith("Shoot day")) {
        await store.update(actor, "projects", project.id, { nextMilestone: `Shoot day on ${newDate.split("-").reverse().join("/")}` });
      }
      const moved = bookings.filter((b) => b.backup || b.status === "confirmed").map((b) => b.crewId);
      const sent = await softSend(approval, [...(await crewEmails(moved)), ...(await clientEmails(shoot.projectId))]);
      await notifyCrew(actor, bookings.filter((b) => b.backup).map((b) => b.crewId), "Shoot moved to the backup date", `${shoot.location}: now ${newDate.split("-").reverse().join("/")}, same call time.`, "/portal/crew");
      return `Shoot moved. Crew holds, the call sheet and the project timeline are updated. ${sentLine(sent, "The message went to the crew and client.")}`;
    }
    case "call_sheet": {
      const sheetId = String(p.callSheetId);
      const sheet = (await store.systemList("callSheets")).find((row) => row.id === sheetId);
      if (!sheet) throw new Error("That call sheet no longer exists.");
      const now = new Date().toISOString();
      const bookings = (await store.systemList("crewBookings")).filter((row) => row.shootDayId === sheet.shootDayId && row.status === "confirmed");
      await store.update(actor, "callSheets", sheetId, { status: "sent", sentAt: now, recipients: bookings.length + 2 });
      await store.update(actor, "shootDays", sheet.shootDayId, { callSheet: "sent" });
      const crew = await store.systemList("crew");
      const existing = (await store.systemList("callSheetConfirmations")).filter((row) => row.callSheetId === sheetId);
      for (const booking of bookings) {
        if (existing.some((row) => row.crewId === booking.crewId)) continue;
        const member = crew.find((row) => row.id === booking.crewId);
        await store.systemInsert(actor, "callSheetConfirmations", { callSheetId: sheetId, crewId: booking.crewId, name: member?.name ?? "Crew", openedAt: null, confirmedAt: null });
      }
      await notifyCrew(actor, bookings.map((b) => b.crewId), `Call sheet v${sheet.version} is ready`, "Open it in your jobs and confirm you've read it.", "/portal/crew");
      const pdf = await callSheetAttachment(sheetId).catch(() => null);
      const sent = sheet.notes?.startsWith("CALL SHEET") ? await softSend(approval, await crewEmails(bookings.map((b) => b.crewId)), sheet.notes, pdf ? [pdf] : undefined) : null;
      return `Call sheet v${sheet.version} sent to ${bookings.length} crew. Confirmations are being tracked.${sent ? ` ${sentLine(sent, "")}` : ""}`.trim();
    }
    case "crew_email":
    case "email":
    case "client_message": {
      const result = await sendEmail(approval, []);
      if (approval.recordTable === "emailThreads" && approval.recordId) await store.update(actor, "emailThreads", approval.recordId, { status: "replied", needsReply: false });
      return sentLine(result, "Sent. It's logged on the record.");
    }
    case "invoice_reminder": {
      const sent = await softSend(approval, []);
      await store.update(actor, "invoices", String(p.invoiceId), { lastReminderOn: today() });
      return `Reminder logged on the invoice. ${sentLine(sent, "")}`.trim();
    }
    case "freelancer_invoice": {
      await store.update(actor, "freelancerInvoices", String(p.freelancerInvoiceId), { status: "approved", approvedBy: actor.viewer.id });
      return "Approved. It's queued for payment in the next Xero run.";
    }
    case "review_tasks": {
      const tasks = (p.tasks as string[]) ?? [];
      const round = (await store.systemList("reviewRounds")).find((row) => row.id === String(p.roundId));
      if (!round) throw new Error("That review round no longer exists.");
      for (const title of tasks) {
        await store.insert(actor, "tasks", {
          title,
          projectId: round.projectId,
          phase: "post",
          assigneeId: (p.assigneeId as string) ?? null,
          start: today(),
          due: today(),
          status: "todo",
          priority: "high",
          parentId: null,
          dependsOn: null,
          notes: `From client review round ${round.round}`,
          lastConfirmedAt: null,
          snoozedUntil: null,
          mondayId: null,
        });
      }
      await store.update(actor, "reviewRounds", round.id, { tasksCreated: true });
      return `${tasks.length} editor tasks created.`;
    }
    case "deck": {
      await store.update(actor, "decks", String(p.deckId), { status: "in_progress" });
      return "The team has the draft. Each section stays marked as an AI draft until someone edits it.";
    }
    case "estimate": {
      await store.update(actor, "estimates", String(p.estimateId), { status: "sent", sentOn: today() });
      const sent = await softSend(approval, []);
      return `Estimate sent to the client. They can approve it in their portal. ${sentLine(sent, "")}`.trim();
    }
    case "signature": {
      const request = (await store.systemList("signatureRequests")).find((row) => row.id === String(p.signatureRequestId));
      if (!request) throw new Error("That signature request no longer exists.");
      if (request.status === "cancelled") throw new Error("That signature request was cancelled, so nothing was sent.");
      if (request.status === "signed") return "It's already signed. Nothing was sent.";
      await store.update(actor, "signatureRequests", request.id, { status: request.status === "draft" ? "sent" : request.status, sentAt: new Date().toISOString() });
      const sent = await softSend(approval, [request.signerEmail]);
      return `Signing link is live for ${request.signerName}. ${sentLine(sent, "Email isn't set up yet, so copy the signing link from the project's Files & links tab and send it yourself.")}`.trim();
    }
    case "status_change": {
      if (p.leaveId) {
        await store.update(actor, "leave", String(p.leaveId), { status: "approved", approverId: actor.viewer.id });
        return "Leave approved.";
      }
      if (p.expenseId) {
        await store.update(actor, "expenses", String(p.expenseId), { status: "approved" });
        return "Expense approved. Finance pays it with the next run.";
      }
      if (p.taskId && p.status) {
        await store.update(actor, "tasks", String(p.taskId), { status: p.status as never, lastConfirmedAt: new Date().toISOString() });
        return "Task updated.";
      }
      return "Done.";
    }
    default:
      return "Approved.";
  }
}

/** When a person turns a draft down: nothing is sent or changed. */
export async function rejectApproval(approval: Approval, actor: Actor): Promise<void> {
  const store = getStore();
  if (approval.kind === "signature" && approval.recordId) {
    await store.update(actor, "signatureRequests", approval.recordId, { status: "cancelled" }).catch(() => undefined);
  }
  if (approval.kind === "status_change" && (approval.payload as { leaveId?: string }).leaveId) {
    await store.update(actor, "leave", String((approval.payload as { leaveId: string }).leaveId), { status: "declined", approverId: actor.viewer.id });
  }
  if (approval.kind === "status_change" && (approval.payload as { expenseId?: string }).expenseId) {
    await store.update(actor, "expenses", String((approval.payload as { expenseId: string }).expenseId), { status: "rejected" });
  }
}
