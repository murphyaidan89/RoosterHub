"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { currentActor } from "@/lib/auth/actor";
import { getStore } from "@/lib/db";
import { TASK_STATUSES } from "@/lib/db/types";
import { formatDate } from "@/lib/dates";

type Result = { ok: true; message: string } | { ok: false; error: string };
const fail = (error: unknown): Result => ({
  ok: false,
  error: error instanceof z.ZodError ? error.issues.map((issue) => issue.message).join(". ") : error instanceof Error ? error.message : "Something went wrong.",
});
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

const leaveSchema = z.object({ kind: z.enum(["annual", "sick", "training", "other"]), start: isoDate, end: isoDate, note: z.string().max(500).optional() });

/** A leave request goes to Leadership & Ops as an approval. */
export async function requestLeave(input: z.input<typeof leaveSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    const data = leaveSchema.parse(input);
    if (data.end < data.start) throw new Error("The end date is before the start date.");
    const store = getStore();
    const leave = await store.insert(actor, "leave", { userId: user.id, kind: data.kind, start: data.start, end: data.end, status: "requested", approverId: null, note: data.note || null });
    await store.systemInsert(actor, "approvals", {
      agent: null,
      runId: null,
      kind: "status_change",
      title: `${user.fullName}: leave ${formatDate(data.start)} to ${formatDate(data.end)}`,
      summary: `${data.kind === "annual" ? "Annual leave" : data.kind === "sick" ? "Sick leave" : data.kind === "training" ? "Training" : "Leave"}${data.note ? `. ${data.note}` : ""}. Check the resource planner for clashes.`,
      payload: { leaveId: leave.id },
      recordTable: "leave",
      recordId: leave.id,
      projectId: null,
      audience: "leadership",
      assigneeId: null,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      aiGenerated: false,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Leave requested. You'll get a notification when it's decided." };
  } catch (error) {
    return fail(error);
  }
}

const timeSchema = z.object({ projectId: z.string().min(1, "Choose a project"), date: isoDate, hours: z.number().min(0.25).max(16), note: z.string().max(300).optional() });

export async function logTime(input: z.input<typeof timeSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    const data = timeSchema.parse(input);
    await getStore().insert(actor, "timeEntries", { userId: user.id, projectId: data.projectId, taskId: null, date: data.date, hours: data.hours, billable: true, note: data.note || null });
    revalidatePath("/", "layout");
    return { ok: true, message: `${data.hours}h logged.` };
  } catch (error) {
    return fail(error);
  }
}

const expenseSchema = z.object({
  description: z.string().trim().min(2, "Say what it was for"),
  category: z.enum(["travel", "meals", "kit", "parking", "other"]),
  euro: z.number().positive("Enter the amount"),
  date: isoDate,
  projectId: z.string().nullable(),
  receiptUrl: z.string().url().nullable().or(z.literal("")),
});

export async function claimExpense(input: z.input<typeof expenseSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    const data = expenseSchema.parse(input);
    const store = getStore();
    const amount = { amountCents: Math.round(data.euro * 100), currency: "EUR" as const };
    const expense = await store.insert(actor, "expenses", {
      userId: user.id,
      projectId: data.projectId,
      category: data.category,
      description: data.description,
      amount,
      date: data.date,
      receiptUrl: data.receiptUrl || null,
      status: "submitted",
    });
    // Like leave, an expense claim waits in Approvals for Leadership & Ops.
    await store.systemInsert(actor, "approvals", {
      agent: null,
      runId: null,
      kind: "status_change",
      title: `${user.fullName}: expense €${data.euro.toFixed(2)} for ${data.description}`,
      summary: `${data.category[0].toUpperCase()}${data.category.slice(1)} on ${formatDate(data.date)}.${data.receiptUrl ? " Receipt linked." : " No receipt linked."}`,
      payload: { expenseId: expense.id },
      recordTable: "expenses",
      recordId: expense.id,
      projectId: data.projectId,
      audience: "leadership",
      assigneeId: null,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      aiGenerated: false,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Expense submitted for approval." };
  } catch (error) {
    return fail(error);
  }
}

const quickTaskSchema = z.object({ title: z.string().trim().min(2, "Name the task"), projectId: z.string().min(1, "Choose a project"), due: isoDate.nullable() });

export async function quickTask(input: z.input<typeof quickTaskSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    const data = quickTaskSchema.parse(input);
    await getStore().insert(actor, "tasks", {
      title: data.title,
      projectId: data.projectId,
      phase: "pre_production",
      assigneeId: user.id,
      start: null,
      due: data.due,
      status: "todo",
      priority: "normal",
      parentId: null,
      dependsOn: null,
      notes: null,
      lastConfirmedAt: null,
      snoozedUntil: null,
      mondayId: null,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Task added to your list." };
  } catch (error) {
    return fail(error);
  }
}

const checkInSchema = z.object({ checkInId: z.string(), changes: z.array(z.object({ taskId: z.string(), status: z.enum(TASK_STATUSES) })) });

/** Monday/Friday check-in: confirm or fix each task's status in one go. */
export async function completeCheckIn(input: z.input<typeof checkInSchema>): Promise<Result> {
  try {
    const { actor } = await currentActor();
    const data = checkInSchema.parse(input);
    const store = getStore();
    const now = new Date().toISOString();
    const tasks = await store.list(actor.viewer, "tasks");
    let changed = 0;
    for (const change of data.changes) {
      const task = tasks.find((row) => row.id === change.taskId);
      if (!task) continue;
      if (task.status !== change.status) changed += 1;
      await store.update(actor, "tasks", task.id, task.status !== change.status ? { status: change.status, lastConfirmedAt: now } : { lastConfirmedAt: now });
    }
    await store.update(actor, "checkIns", data.checkInId, { status: "done", completedAt: now, tasksReviewed: data.changes.length, tasksChanged: changed });
    revalidatePath("/", "layout");
    return { ok: true, message: `Thanks. ${data.changes.length} tasks confirmed${changed ? `, ${changed} updated` : ""}.` };
  } catch (error) {
    return fail(error);
  }
}

export async function snoozeCheckIn(checkInId: string): Promise<Result> {
  try {
    const { actor } = await currentActor();
    await getStore().update(actor, "checkIns", checkInId, { status: "snoozed", snoozedUntil: new Date(Date.now() + 2 * 3600000).toISOString() });
    revalidatePath("/", "layout");
    return { ok: true, message: "Snoozed for two hours." };
  } catch (error) {
    return fail(error);
  }
}

export async function markNotificationsRead(ids: string[]): Promise<Result> {
  try {
    const { actor } = await currentActor();
    const store = getStore();
    const now = new Date().toISOString();
    for (const id of ids.slice(0, 100)) await store.update(actor, "notifications", id, { readAt: now });
    revalidatePath("/", "layout");
    return { ok: true, message: "Marked as read." };
  } catch (error) {
    return fail(error);
  }
}

/** Projects the person can see, for the quick-add forms. */
export async function quickAddOptions(): Promise<{ projects: { id: string; name: string }[] }> {
  const { actor } = await currentActor();
  const projects = await getStore().list(actor.viewer, "projects");
  return { projects: projects.filter((row) => row.stage !== "wrapped").map((row) => ({ id: row.id, name: row.name })) };
}

export type NotificationItem = { id: string; title: string; body: string | null; href: string | null; createdAt: string; read: boolean; ai: boolean; kind: string };

export async function myNotifications(): Promise<NotificationItem[]> {
  const { user, actor } = await currentActor();
  const rows = await getStore().list(actor.viewer, "notifications");
  return rows
    .filter((row) => row.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30)
    .map((row) => ({ id: row.id, title: row.title, body: row.body, href: row.href, createdAt: row.createdAt, read: Boolean(row.readAt), ai: row.aiGenerated, kind: row.kind }));
}
