"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { attachProjectFile, setUpProjectFolder } from "@/lib/drive/project-files";
import { DRIVE_TEMPLATE_KEY, driveTemplateSchema, normaliseFolders, type FileKind } from "@/lib/drive/template";

type Result<T = object> = ({ ok: true; message: string } & T) | { ok: false; error: string };

const failed = (error: unknown): { ok: false; error: string } => {
  if (error instanceof z.ZodError) return { ok: false, error: error.issues.map((issue) => issue.message).join(". ") };
  const message = error instanceof Error ? error.message : "Something went wrong.";
  if (/relation .*(project_files|workspace_settings).* does not exist|could not find the table/i.test(message))
    return { ok: false, error: "The database needs this week's update first. Run the patch from the setup guide (supabase-patch-project-codes-and-drive.sql) in Supabase." };
  return { ok: false, error: message };
};

async function staffProject(projectId: string) {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can do this.");
  const project = await getStore().get(actor.viewer, "projects", projectId);
  if (!project) throw new Error("Project not found.");
  return { user, actor, project };
}

/** Makes the project's Google Drive folder from the template, or adds any template folders it's missing. */
export async function createProjectDriveFolder(projectId: string): Promise<Result<{ url: string | null; status: string }>> {
  try {
    const { user, actor, project } = await staffProject(z.string().min(1).parse(projectId));
    const outcome = await setUpProjectFolder(user, actor, project);
    revalidatePath(`/projects/${projectId}`);
    if (!outcome.url) return { ok: false, error: outcome.message };
    return { ok: true, message: outcome.message, url: outcome.url, status: outcome.status };
  } catch (error) {
    return failed(error);
  }
}

const uploadSchema = z.object({
  projectId: z.string().min(1),
  kind: z.enum(["brief", "reference", "doc", "contract"] satisfies FileKind[]),
  label: z.string().trim().max(200).default(""),
  /** "0": keep it in the hub only (no Drive copy). */
  drive: z.enum(["0", "1"]).default("1"),
});

/** One attached file (brief, reference, doc, contract): kept in the hub and copied into the Drive folder. */
export async function uploadProjectFile(form: FormData): Promise<Result<{ fileId: string; driveUrl: string | null }>> {
  try {
    const data = uploadSchema.parse({ projectId: form.get("projectId"), kind: form.get("kind") || "doc", label: form.get("label") ?? "", drive: form.get("drive") ?? undefined });
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new Error("Choose a file to attach.");
    const { user, actor, project } = await staffProject(data.projectId);
    const { file: saved, message } = await attachProjectFile(user, actor, project, {
      kind: data.kind,
      label: data.label,
      originalName: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
      contentType: file.type,
      toDrive: data.drive === "1",
    });
    revalidatePath(`/projects/${project.id}`);
    return { ok: true, message, fileId: saved.id, driveUrl: saved.driveUrl };
  } catch (error) {
    return failed(error);
  }
}

/** Settings → Workspace: the Drive folder template. Leadership only (database rules agree). */
export async function saveDriveTemplate(input: z.input<typeof driveTemplateSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership") throw new PermissionError("Only Leadership & Ops can change the folder template.");
    const parsed = driveTemplateSchema.parse(input);
    if (!parsed.folderName.includes("{code}")) throw new Error("Keep {code} in the project folder name, so every folder carries the project code.");
    const value = { ...parsed, folders: normaliseFolders(parsed.folders) };
    const store = getStore();
    const existing = (await store.list(actor.viewer, "workspaceSettings")).find((row) => row.key === DRIVE_TEMPLATE_KEY);
    if (existing) await store.update(actor, "workspaceSettings", existing.id, { value });
    else await store.insert(actor, "workspaceSettings", { key: DRIVE_TEMPLATE_KEY, value });
    revalidatePath("/admin");
    return { ok: true, message: "Folder template saved. New project folders use it; press “Update Drive folder” on a project to add new folders there too." };
  } catch (error) {
    return failed(error);
  }
}
