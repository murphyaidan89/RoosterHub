import "server-only";

import { driveStatusHint, folderIdFromUrl, getProjectDrive, type DriveStatus } from "@/integrations/google/drive";
import { getFileStorage, MAX_FILE_BYTES, safeFileName } from "@/integrations/storage";
import type { SessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import type { Project, ProjectFile } from "@/lib/db/types";
import { DRIVE_TEMPLATE_KEY, folderForKind, projectFileName, projectFolderName, readDriveTemplate, type DriveTemplate, type FileKind } from "./template";

/**
 * Project folders and attached files. Each attached file is kept in the hub's
 * private storage (so it opens from the project page with the same
 * permissions as everything else) and, when Google is connected with Drive,
 * copied into the right folder of the project's Drive folder, named with the
 * project code.
 */

export async function loadDriveTemplate(): Promise<DriveTemplate> {
  // Until the patch adding workspace settings has run, the table is missing: use the default.
  const rows = await getStore()
    .systemList("workspaceSettings")
    .catch(() => []);
  return readDriveTemplate(rows.find((row) => row.key === DRIVE_TEMPLATE_KEY)?.value);
}

async function clientName(actor: Actor, project: Project): Promise<string> {
  const client = await getStore().get(actor.viewer, "clients", project.clientId);
  return client?.name ?? project.name.split(" · ")[0];
}

export type FolderOutcome = { status: DriveStatus; url: string | null; message: string };

/** Makes the project's Drive folder from the template (or adds missing template folders) and saves the link on the project. */
export async function setUpProjectFolder(user: SessionUser, actor: Actor, project: Project): Promise<FolderOutcome> {
  const { drive, status } = await getProjectDrive(user);
  if (!drive) return { status, url: null, message: driveStatusHint(status) ?? "Drive isn't available." };
  const template = await loadDriveTemplate();
  const client = await clientName(actor, project);
  const folder = await drive.ensureProjectFolder({
    rootName: template.rootName,
    projectId: project.id,
    folderName: projectFolderName(template, project, client),
    folders: template.folders.map((row) => row.path),
    existingFolderId: folderIdFromUrl(project.driveUrl),
  });
  if (project.driveUrl !== folder.url) {
    await getStore().update(actor, "projects", project.id, { driveUrl: folder.url });
    // A link someone pasted before (a folder the hub didn't make) is kept on the Files & links tab.
    if (project.driveUrl && !project.driveUrl.includes("/folders/sample-")) {
      await getStore()
        .insert(actor, "projectLinks", { projectId: project.id, label: "Earlier Drive folder", url: project.driveUrl, kind: "folder" })
        .catch(() => undefined);
    }
  }
  const sample = drive.source === "mock" ? " (sample: connect Google to make it for real)" : "";
  const message = folder.created ? `Drive folder ready, with ${template.folders.length} folders inside${sample}.` : `Drive folder is up to date${sample}.`;
  return { status, url: folder.url, message };
}

export type AttachInput = {
  kind: FileKind;
  label: string;
  originalName: string;
  bytes: Uint8Array;
  contentType: string;
  /** false: keep it in the hub only. */
  toDrive?: boolean;
};

/** Files one attachment on the project, and copies it to Drive when it can. */
export async function attachProjectFile(user: SessionUser, actor: Actor, project: Project, input: AttachInput): Promise<{ file: ProjectFile; message: string }> {
  if (input.bytes.byteLength > MAX_FILE_BYTES) throw new Error(`"${input.originalName}" is over 4 MB. Put big files straight into the project's Drive folder, or add a link.`);
  if (!input.bytes.byteLength) throw new Error(`"${input.originalName}" is empty.`);
  const store = getStore();
  const template = await loadDriveTemplate();
  const client = await clientName(actor, project);
  const fileName = projectFileName(template, project, client, input.kind, input.originalName, input.label);
  const contentType = input.contentType || "application/octet-stream";

  // Drive first (best effort): the folder is made if the project doesn't have one yet.
  let driveUrl: string | null = null;
  let driveNote = "";
  try {
    const { drive, status } = input.toDrive === false ? { drive: null, status: "sample" as const } : await getProjectDrive(user);
    if (drive && drive.source === "live") {
      // Makes the folder if the project has none (or only a folder the hub can't reach).
      const folderId = folderIdFromUrl((await setUpProjectFolder(user, actor, project)).url);
      if (folderId) {
        const uploaded = await drive.uploadFile({ projectId: project.id, projectFolderId: folderId, folderPath: folderForKind(template, input.kind), name: fileName, bytes: input.bytes, contentType });
        driveUrl = uploaded.url;
      }
    } else if (status !== "sample") {
      driveNote = ` Not copied to Drive: ${driveStatusHint(status)}`;
    }
  } catch (error) {
    driveNote = ` Not copied to Drive: ${error instanceof Error ? error.message : "Drive didn't answer."}`;
  }

  // The hub's own copy, so the file opens from the project page.
  const path = `projects/${project.id}/${crypto.randomUUID().slice(0, 8)}-${safeFileName(fileName)}`;
  let filePath = path;
  try {
    await getFileStorage().put(path, input.bytes, contentType);
  } catch (error) {
    // With a Drive copy the link is enough; without one there's nothing to keep.
    if (!driveUrl) throw error;
    filePath = "";
  }
  const file = await store.insert(actor, "projectFiles", {
    projectId: project.id,
    label: input.label.trim() || fileName,
    fileName,
    filePath,
    contentType,
    sizeBytes: input.bytes.byteLength,
    kind: input.kind === "call_sheet" ? "file" : input.kind,
    callSheetId: null,
    driveUrl,
  });
  return { file, message: `${fileName} attached${driveUrl ? " and saved in the Drive folder" : ""}.${driveNote}` };
}

/**
 * Where the hub should put a file it makes itself (a deck, a call sheet) in the
 * project's Drive folder: the template folder for that kind, made if missing,
 * plus the file name with the project code. Null when Drive isn't connected
 * with the Drive permission in this browser (then keep the file in the hub).
 */
export async function driveFolderFor(
  user: SessionUser,
  actor: Actor,
  project: Project,
  kind: FileKind,
  originalName: string,
): Promise<{ folderId: string; fileName: string } | null> {
  const { drive } = await getProjectDrive(user);
  if (!drive || drive.source !== "live") return null;
  const folderId = folderIdFromUrl((await setUpProjectFolder(user, actor, project)).url);
  if (!folderId) return null;
  const template = await loadDriveTemplate();
  const client = await clientName(actor, project);
  return {
    folderId: await drive.folderFor({ projectId: project.id, projectFolderId: folderId, folderPath: folderForKind(template, kind) }),
    fileName: projectFileName(template, project, client, kind, originalName),
  };
}
