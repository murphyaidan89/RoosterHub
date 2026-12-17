import "server-only";

import { getGoogleOutbox } from "@/integrations/google/outbox";
import { getFileStorage, safeFileName } from "@/integrations/storage";
import { extractJson, generateLive } from "@/lib/ai/router";
import type { SessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import type { CallSheet, CallSheetTemplate, ProjectFile } from "@/lib/db/types";
import type { CallSheetInput } from "./call-sheet";
import { callSheetPdf } from "./call-sheet-pdf";
import { AI_LOOPS, DOCX_TYPE, fillTemplate, hasMapPicture, normaliseTag, templateData, templateTags, unknownTags } from "./call-sheet-template";
import { locationMap } from "./static-map";

/**
 * Turns a drafted call sheet into a PDF and files it on the project
 * (Files & links tab), ready to attach to the crew email or Gmail draft.
 *
 * With a default Word template: the hub fills it, the AI writes any
 * placeholder the hub has no data for, and Google Drive turns it into a PDF
 * (the temporary Drive copy is deleted). Without Google, the filled Word file
 * is filed too, next to the hub's own PDF. With no template: the hub's own PDF.
 */

export type PdfOutcome = { file: ProjectFile; message: string };

export async function defaultTemplate(): Promise<CallSheetTemplate | null> {
  // Until the call sheet patch has run on the database the table is missing: no template.
  const templates = await getStore().systemList("callSheetTemplates").catch(() => []);
  return templates.find((row) => row.isDefault) ?? null;
}

/** The AI's values for placeholders the hub has no field for (e.g. {{Dress code}}). */
type AiValues = Record<string, string | Record<string, string>[]>;

async function aiValues(tags: string[], plainSheet: string, model: string | undefined): Promise<AiValues> {
  if (!tags.length) return {};
  const loops = tags.filter((tag) => tag.startsWith("#")).map((tag) => ({ tag: tag.slice(1), fields: AI_LOOPS[normaliseTag(tag)] ?? [] }));
  const fields = tags.filter((tag) => !tag.startsWith("#"));
  const asks = [
    ...fields.map((tag) => `"${tag}": a few words to three short lines`),
    ...loops.map((loop) => `"${loop.tag}": an array of 1 to 8 rows, each an object with keys ${loop.fields.map((f) => `"${f}"`).join(", ")} (short text)`),
  ];
  const live = await generateLive({
    model,
    maxOutputTokens: 800,
    system:
      "You fill in extra fields on a film crew call sheet for Maverick Social, a social video production agency in Ireland. Use only the call sheet details given and sensible production practice. Short, practical, Irish/UK English, 24-hour times. Never include rates, budgets, fees or internal notes. If a field can't be worked out, write \"TBC\".",
    prompt: `Call sheet:\n${plainSheet}\n\nReply with JSON only: one object with exactly these keys:\n${asks.join("\n")}`,
  });
  const parsed = live ? extractJson(live.text) : null;
  const got = (key: string) => (parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>)[key] : undefined);
  const values: AiValues = {};
  for (const tag of fields) {
    const value = got(tag);
    values[tag] = typeof value === "string" && value.trim() ? value.trim() : "TBC";
  }
  for (const loop of loops) {
    const value = got(loop.tag);
    const rows = Array.isArray(value)
      ? value
          .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
          .slice(0, 8)
          .map((row) => Object.fromEntries(loop.fields.map((field) => [field, typeof row[field] === "string" ? String(row[field]) : ""])))
      : [];
    values[loop.tag] = rows.length ? rows : [Object.fromEntries(loop.fields.map((field, index) => [field, index === 0 ? "All crew" : "TBC"]))];
  }
  return values;
}

async function fileOnProject(actor: Actor, sheet: CallSheet, kind: ProjectFile["kind"], bytes: Uint8Array, fileName: string, contentType: string, label: string): Promise<ProjectFile> {
  const store = getStore();
  const path = `call-sheets/${sheet.projectId}/${sheet.id}/${safeFileName(fileName)}`;
  await getFileStorage().put(path, bytes, contentType);
  const existing = (await store.list(actor.viewer, "projectFiles")).find((row) => row.callSheetId === sheet.id && row.kind === kind);
  const values = { label, fileName, filePath: path, contentType, sizeBytes: bytes.byteLength };
  if (existing) {
    if (existing.filePath !== path) await getFileStorage().remove(existing.filePath).catch(() => undefined);
    return store.update(actor, "projectFiles", existing.id, values);
  }
  return store.insert(actor, "projectFiles", { projectId: sheet.projectId, kind, callSheetId: sheet.id, ...values });
}

export async function makeCallSheetPdf(opts: {
  user: SessionUser;
  actor: Actor;
  sheet: CallSheet;
  input: CallSheetInput;
  /** The plain-text call sheet (buildCallSheet). */
  plainSheet: string;
  model?: string;
  aiNotes: boolean;
}): Promise<PdfOutcome> {
  const { actor, sheet, input, plainSheet } = opts;
  const baseName = safeFileName(`${input.project?.code ? `${input.project.code} ` : ""}Call sheet v${sheet.version} ${input.project?.name ?? input.shoot.location} ${input.shoot.date}`).replace(/\.+$/, "");
  const label = `Call sheet v${sheet.version}: ${input.shoot.location}, ${input.shoot.date.split("-").reverse().join("/")}`;
  const template = await defaultTemplate();

  if (template) {
    const stored = await getFileStorage().get(template.filePath);
    if (stored) {
      const tags = templateTags(stored.bytes);
      const [extra, map] = await Promise.all([
        aiValues(unknownTags(tags), plainSheet, opts.model),
        hasMapPicture(stored.bytes) ? locationMap(input.location?.lat, input.location?.lng).catch(() => null) : Promise.resolve(null),
      ]);
      const filled = fillTemplate(stored.bytes, templateData(input), extra, map?.png);
      const google = await getGoogleOutbox(opts.user).catch(() => null);
      if (google?.canConvert) {
        try {
          const pdf = await google.outbox.docxToPdf(filled, baseName);
          const file = await fileOnProject(actor, sheet, "call_sheet_pdf", pdf, `${baseName}.pdf`, "application/pdf", label);
          return { file, message: `PDF made from your "${template.name}" template and saved in the project's Files & links.` };
        } catch (error) {
          console.error("Template PDF conversion failed; using the hub's own layout", error);
        }
      }
      await fileOnProject(actor, sheet, "call_sheet_docx", filled, `${baseName}.docx`, DOCX_TYPE, `${label} (Word)`);
      const pdf = await callSheetPdf(plainSheet, { aiNote: opts.aiNotes });
      const file = await fileOnProject(actor, sheet, "call_sheet_pdf", pdf, `${baseName}.pdf`, "application/pdf", label);
      const why = !google
        ? "Google didn't answer"
        : google.status === "sample"
          ? "Google isn't set up in this hub yet"
          : google.status === "connect"
            ? "Google isn't connected in this browser (Settings → Integrations → Connect Google)"
            : !google.canConvert
              ? "Google needs connecting again to make PDFs from your template (Settings → Integrations → Reconnect Google)"
              : "Google couldn't convert it just now";
      return { file, message: `Your template was filled and saved as a Word file. ${why}, so the PDF uses the hub's own layout for now.` };
    }
  }

  const pdf = await callSheetPdf(plainSheet, { aiNote: opts.aiNotes });
  const file = await fileOnProject(actor, sheet, "call_sheet_pdf", pdf, `${baseName}.pdf`, "application/pdf", label);
  return { file, message: template ? "The template file is missing, so the PDF uses the hub's own layout. Upload the template again." : "PDF saved in the project's Files & links." };
}

/** The call sheet's PDF, for attaching to an email or Gmail draft. */
export async function callSheetAttachment(callSheetId: string): Promise<{ fileName: string; contentType: string; bytes: Uint8Array } | null> {
  const files = await getStore().systemList("projectFiles").catch(() => []);
  const row = files.find((file) => file.callSheetId === callSheetId && file.kind === "call_sheet_pdf");
  if (!row) return null;
  const stored = await getFileStorage().get(row.filePath);
  return stored ? { fileName: row.fileName, contentType: row.contentType, bytes: stored.bytes } : null;
}
