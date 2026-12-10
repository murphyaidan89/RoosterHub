"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { isTableName, type TableName } from "@/lib/db/registry";
import { blankRow, validateNew, validatePatch } from "@/lib/db/validate";
import type { ActivityEntry, Comment } from "@/lib/db/types";

/**
 * Generic record actions used by the shared table, drawer and forms. Every
 * call is validated with Zod and runs as the signed-in person, so the store's
 * row-level rules decide whether it's allowed.
 */
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

function tableOf(name: string): TableName {
  if (!isTableName(name)) throw new Error("Unknown table");
  return name;
}

function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof PermissionError) return { ok: false, error: error.message };
  if (error instanceof z.ZodError) return { ok: false, error: error.issues.map((issue) => issue.message).join(", ") };
  return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
}

export async function updateRecord(table: string, id: string, patch: Record<string, unknown>, path?: string): Promise<ActionResult> {
  try {
    const { actor } = await currentActor();
    const name = tableOf(table);
    await getStore().update(actor, name, z.string().min(1).parse(id), validatePatch(name, patch) as never);
    revalidatePath(path ?? "/", "layout");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function createRecord(table: string, values: Record<string, unknown>, path?: string): Promise<ActionResult<{ id: string }>> {
  try {
    const { actor } = await currentActor();
    const name = tableOf(table);
    const row = validateNew(name, { ...blankRow(name), ...values });
    const created = await getStore().insert(actor, name, row as never);
    revalidatePath(path ?? "/", "layout");
    return { ok: true, data: { id: (created as { id: string }).id } };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteRecord(table: string, id: string, path?: string): Promise<ActionResult> {
  try {
    const { actor } = await currentActor();
    await getStore().remove(actor, tableOf(table), id);
    revalidatePath(path ?? "/", "layout");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export type RecordExtras = { comments: Comment[]; activity: ActivityEntry[] };

/** Comments and history for the record drawer, as the viewer may see them. */
export async function loadRecordExtras(table: string, id: string): Promise<ActionResult<RecordExtras>> {
  try {
    const { user } = await currentActor();
    const viewer = { id: user.id, role: user.role };
    const store = getStore();
    const [comments, activity] = await Promise.all([store.list(viewer, "comments"), store.list(viewer, "activityLog")]);
    return {
      ok: true,
      data: {
        comments: comments.filter((comment) => comment.recordTable === table && comment.recordId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        activity: activity.filter((entry) => entry.recordTable === table && entry.recordId === id).slice(0, 50),
      },
    };
  } catch (error) {
    return fail(error);
  }
}

const commentSchema = z.object({
  table: z.string(),
  id: z.string().min(1),
  body: z.string().trim().min(1, "Write something first").max(4000),
  projectId: z.string().nullable(),
  audience: z.enum(["internal", "client"]),
});

export async function addComment(input: z.input<typeof commentSchema>, path?: string): Promise<ActionResult> {
  try {
    const { user, actor } = await currentActor();
    const parsed = commentSchema.parse(input);
    const store = getStore();
    const people = await store.list({ id: user.id, role: user.role }, "profiles");
    const mentions = people.filter((person) => parsed.body.includes(`@${person.fullName.split(" ")[0]}`)).map((person) => person.id);
    await store.insert(actor, "comments", {
      recordTable: tableOf(parsed.table),
      recordId: parsed.id,
      projectId: parsed.projectId,
      authorId: user.id,
      authorName: user.fullName,
      body: parsed.body,
      audience: user.role === "client" ? "client" : parsed.audience,
      mentions,
    });
    revalidatePath(path ?? "/", "layout");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

const viewSchema = z.object({
  tableKey: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(80),
  shared: z.boolean(),
  config: z.record(z.string(), z.unknown()),
});

export async function saveView(input: z.input<typeof viewSchema>, path?: string): Promise<ActionResult<{ id: string }>> {
  try {
    const { user, actor } = await currentActor();
    const parsed = viewSchema.parse(input);
    const created = await getStore().insert(actor, "savedViews", { ...parsed, userId: user.id });
    revalidatePath(path ?? "/", "layout");
    return { ok: true, data: { id: created.id } };
  } catch (error) {
    return fail(error);
  }
}
