"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getFileStorage, MAX_FILE_BYTES, safeFileName } from "@/integrations/storage";
import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { TemplateError, templateTags, unknownTags } from "@/lib/production/call-sheet-template";

/** Call sheet templates (Production → Call sheets): upload, choose the default, remove. */
type Result = { ok: true; message: string } | { ok: false; error: string };

async function staff() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can manage call sheet templates.");
  return { user, actor };
}

function fail(error: unknown): Result {
  if (error instanceof TemplateError || error instanceof PermissionError) return { ok: false, error: error.message };
  const message = error instanceof Error ? error.message : "";
  if (/call_sheet_templates|project_files|relation .* does not exist|schema cache/i.test(message)) {
    return { ok: false, error: "The database needs the call sheet patch first (guides/supabase-patch-call-sheets.sql in Supabase → SQL Editor)." };
  }
  return { ok: false, error: message || "Something went wrong." };
}

const done = (message: string): Result => {
  revalidatePath("/production", "layout");
  return { ok: true, message };
};

export async function uploadCallSheetTemplate(_previous: Result | null, form: FormData): Promise<Result> {
  try {
    const { actor } = await staff();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose your Word file first." };
    if (!/\.docx$/i.test(file.name)) return { ok: false, error: "Upload a Word file (.docx). In Google Docs: File → Download → Microsoft Word. A PDF can't be filled in." };
    if (file.size > MAX_FILE_BYTES) return { ok: false, error: "That file is over 4 MB. Compress the images in it and try again." };
    const name = z.string().trim().max(80).parse(String(form.get("name") ?? "")) || file.name.replace(/\.docx$/i, "");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fields = templateTags(bytes);
    const store = getStore();
    const existing = await store.list(actor.viewer, "callSheetTemplates");
    const path = `templates/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    await getFileStorage().put(path, bytes, file.type || "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const makeDefault = !existing.some((row) => row.isDefault) || form.get("makeDefault") === "on";
    if (makeDefault) for (const row of existing.filter((r) => r.isDefault)) await store.update(actor, "callSheetTemplates", row.id, { isDefault: false });
    await store.insert(actor, "callSheetTemplates", { name, fileName: file.name, filePath: path, fields, isDefault: makeDefault });
    const aiFields = unknownTags(fields);
    const found = fields.length
      ? `Found ${fields.length} placeholder${fields.length === 1 ? "" : "s"}.${aiFields.length ? ` The AI will write: ${aiFields.join(", ")}.` : ""}`
      : "No {{placeholders}} found yet, so it would come out unchanged. Add some (see the list below) and upload it again.";
    return done(`Template "${name}" uploaded${makeDefault ? " and used for new call sheets" : ""}. ${found}`);
  } catch (error) {
    return fail(error);
  }
}

export async function setDefaultCallSheetTemplate(id: string): Promise<Result> {
  try {
    const { actor } = await staff();
    const store = getStore();
    const templates = await store.list(actor.viewer, "callSheetTemplates");
    const chosen = templates.find((row) => row.id === id);
    if (!chosen) return { ok: false, error: "That template no longer exists." };
    for (const row of templates) {
      if (row.isDefault !== (row.id === id)) await store.update(actor, "callSheetTemplates", row.id, { isDefault: row.id === id });
    }
    return done(`New call sheets now use "${chosen.name}".`);
  } catch (error) {
    return fail(error);
  }
}

/** Stop using templates: new call sheets use the hub's own layout. */
export async function switchToBuiltInLayout(): Promise<Result> {
  try {
    const { actor } = await staff();
    const store = getStore();
    for (const row of (await store.list(actor.viewer, "callSheetTemplates")).filter((r) => r.isDefault)) {
      await store.update(actor, "callSheetTemplates", row.id, { isDefault: false });
    }
    return done("New call sheets use the hub's own layout.");
  } catch (error) {
    return fail(error);
  }
}

export async function removeCallSheetTemplate(id: string): Promise<Result> {
  try {
    const { actor } = await staff();
    const store = getStore();
    const template = await store.get(actor.viewer, "callSheetTemplates", id);
    if (!template) return { ok: false, error: "That template no longer exists." };
    await store.remove(actor, "callSheetTemplates", id);
    await getFileStorage().remove(template.filePath).catch(() => undefined);
    return done(`Removed "${template.name}".${template.isDefault ? " New call sheets use the hub's own layout until you choose another." : ""}`);
  } catch (error) {
    return fail(error);
  }
}
