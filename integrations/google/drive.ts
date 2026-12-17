import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

import type { SessionUser } from "@/lib/auth/session";
import { canConvertDocs, GoogleAuthError, googleClientFromEnv, refreshAccessToken } from "./oauth";
import { defaultKeyMaterial, GOOGLE_TOKEN_COOKIE, openToken } from "./token-store";

/**
 * Project folders in Google Drive (CLAUDE.md rules 3 and 4: the hub keeps the
 * link; the adapter has a mock). Uses the drive.file permission, so the hub
 * only ever sees folders and files it made itself.
 *
 * Every folder the hub makes is tagged (appProperties), so it finds them again
 * even after someone renames them or moves the main folder into a shared drive.
 */

export type DriveFolder = { id: string; url: string };
export type DriveUpload = { id: string; url: string };

export interface ProjectDrive {
  readonly source: "mock" | "live";
  /**
   * Makes (or finds) the project's folder inside the main folder, and any
   * template folders missing from it. Folders already there are left alone.
   */
  ensureProjectFolder(input: { rootName: string; projectId: string; folderName: string; folders: string[]; existingFolderId: string | null }): Promise<DriveFolder & { created: number }>;
  /** The id of a template folder of the project, made (with its parents) if missing; null path = the project folder. */
  folderFor(input: { projectId: string; projectFolderId: string; folderPath: string | null }): Promise<string>;
  /** Uploads one file into a template folder of the project (made if missing); null path = the project folder itself. */
  uploadFile(input: { projectId: string; projectFolderId: string; folderPath: string | null; name: string; bytes: Uint8Array; contentType: string }): Promise<DriveUpload>;
}

export const FOLDER_MIME = "application/vnd.google-apps.folder";
const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink";
const ALL_DRIVES = "supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives";

export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

/** The folder id in a Drive folder link, if it is one. */
export function folderIdFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)/);
  return match && !match[1].startsWith("sample-") ? match[1] : null;
}

/** Sample Drive for the demo (no Google keys): believable links, nothing leaves the hub. */
export const mockDrive: ProjectDrive = {
  source: "mock",
  async ensureProjectFolder({ projectId, folders, existingFolderId }) {
    const id = existingFolderId ?? `sample-${projectId}`;
    return { id, url: folderUrl(id), created: existingFolderId ? 0 : folders.length + 1 };
  },
  async folderFor({ projectFolderId }) {
    return projectFolderId;
  },
  async uploadFile({ projectId, name }) {
    const id = `sample-${projectId}-${Date.now().toString(36)}`;
    return { id, url: `https://drive.google.com/file/d/${id}/view?name=${encodeURIComponent(name)}` };
  },
};

const quote = (value: string) => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

async function ok(response: Response, what: string): Promise<Response> {
  if (response.ok) return response;
  const detail = await response.text().catch(() => "");
  const reason = detail.match(/"message":\s*"([^"]+)"/)?.[1];
  throw new Error(`Google Drive couldn't ${what} (${response.status}${reason ? `: ${reason}` : ""}).`);
}

const listSchema = z.object({ files: z.array(z.object({ id: z.string(), name: z.string().optional(), appProperties: z.record(z.string(), z.string()).optional() }).loose()).default([]) }).loose();

export function createLiveDrive(accessToken: string, fetchImpl: typeof fetch = fetch): ProjectDrive {
  const auth = { Authorization: `Bearer ${accessToken}` };

  async function find(q: string): Promise<{ id: string; name?: string; appProperties?: Record<string, string> }[]> {
    const url = `${DRIVE_FILES}?${ALL_DRIVES}&pageSize=100&fields=files(id,name,appProperties)&q=${encodeURIComponent(`${q} and trashed=false`)}`;
    const response = await ok(await fetchImpl(url, { headers: auth, cache: "no-store" }), "look for the project folder");
    return listSchema.parse(await response.json()).files;
  }

  async function makeFolder(name: string, parent: string | null, appProperties: Record<string, string>): Promise<string> {
    const response = await ok(
      await fetchImpl(`${DRIVE_FILES}?supportsAllDrives=true&fields=id`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parent ? { parents: [parent] } : {}), appProperties }),
        cache: "no-store",
      }),
      `make the folder "${name}"`,
    );
    return z.object({ id: z.string() }).parse(await response.json()).id;
  }

  async function exists(id: string): Promise<boolean> {
    const response = await fetchImpl(`${DRIVE_FILES}/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id,trashed`, { headers: auth, cache: "no-store" });
    if (!response.ok) return false;
    const body = z.object({ trashed: z.boolean().optional() }).loose().parse(await response.json());
    return !body.trashed;
  }

  /** The main folder: found by its tag, else made in My Drive. */
  async function rootFolder(rootName: string): Promise<string> {
    const [found] = await find(`mimeType=${quote(FOLDER_MIME)} and appProperties has { key='rooster' and value='projects-root' }`);
    return found?.id ?? makeFolder(rootName, null, { rooster: "projects-root" });
  }

  /** Template folders already in the project, by path. */
  async function subfolders(projectId: string): Promise<Map<string, string>> {
    const rows = await find(`mimeType=${quote(FOLDER_MIME)} and appProperties has { key='roosterProject' and value=${quote(projectId)} }`);
    const map = new Map<string, string>();
    for (const row of rows) {
      const path = row.appProperties?.roosterPath;
      if (path) map.set(path, row.id);
    }
    return map;
  }

  /** Makes each path (parents first) that isn't there yet. Returns how many were made. */
  async function ensurePaths(projectId: string, projectFolderId: string, paths: string[], known: Map<string, string>): Promise<number> {
    let made = 0;
    const byDepth = [...new Set(paths)].sort((a, b) => a.split("/").length - b.split("/").length);
    for (const path of byDepth) {
      if (known.has(path)) continue;
      const parts = path.split("/");
      const parentPath = parts.slice(0, -1).join("/");
      const parent = parentPath ? known.get(parentPath) : projectFolderId;
      if (!parent) continue;
      known.set(path, await makeFolder(parts[parts.length - 1], parent, { roosterProject: projectId, roosterPath: path }));
      made += 1;
    }
    return made;
  }

  return {
    source: "live",
    async ensureProjectFolder({ rootName, projectId, folderName, folders, existingFolderId }) {
      let id = existingFolderId && (await exists(existingFolderId)) ? existingFolderId : null;
      let made = 0;
      if (!id) {
        const [tagged] = await find(`mimeType=${quote(FOLDER_MIME)} and appProperties has { key='roosterProjectFolder' and value=${quote(projectId)} }`);
        id = tagged?.id ?? null;
      }
      if (!id) {
        id = await makeFolder(folderName, await rootFolder(rootName), { roosterProjectFolder: projectId });
        made += 1;
      }
      // Paths with every parent, so "02 Pre-production/Call sheets" also makes "02 Pre-production".
      const paths = folders.flatMap((path) => path.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/")));
      made += await ensurePaths(projectId, id, paths, await subfolders(projectId));
      return { id, url: folderUrl(id), created: made };
    },

    async folderFor({ projectId, projectFolderId, folderPath }) {
      if (!folderPath) return projectFolderId;
      const known = await subfolders(projectId);
      const paths = folderPath.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"));
      await ensurePaths(projectId, projectFolderId, paths, known);
      return known.get(folderPath) ?? projectFolderId;
    },

    async uploadFile({ projectId, projectFolderId, folderPath, name, bytes, contentType }) {
      const parent = await this.folderFor({ projectId, projectFolderId, folderPath });
      const boundary = `rooster-${crypto.randomUUID()}`;
      const metadata = JSON.stringify({ name, parents: [parent], appProperties: { roosterProject: projectId } });
      const head = Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${contentType || "application/octet-stream"}\r\n\r\n`);
      const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
      const response = await ok(
        await fetchImpl(DRIVE_UPLOAD, {
          method: "POST",
          headers: { ...auth, "Content-Type": `multipart/related; boundary=${boundary}` },
          body: Buffer.concat([head, Buffer.from(bytes), tail]),
          cache: "no-store",
        }),
        `upload "${name}"`,
      );
      const body = z.object({ id: z.string(), webViewLink: z.string().optional() }).loose().parse(await response.json());
      return { id: body.id, url: body.webViewLink ?? `https://drive.google.com/file/d/${body.id}/view` };
    },
  };
}

/**
 * ready: Drive folders are made in this person's Google account.
 * sample: no Google keys, so folders are simulated.
 * connect: Google isn't connected in this browser. reconnect: connected without Drive permission.
 */
export type DriveStatus = "ready" | "sample" | "connect" | "reconnect";

export async function getProjectDrive(user: SessionUser): Promise<{ drive: ProjectDrive | null; status: DriveStatus }> {
  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  if (!client || !material) return { drive: mockDrive, status: "sample" };
  const stored = await openToken((await cookies()).get(GOOGLE_TOKEN_COOKIE)?.value, user.id, material);
  if (!stored) return { drive: null, status: "connect" };
  if (!canConvertDocs(stored.scope)) return { drive: null, status: "reconnect" };
  try {
    const accessToken = await refreshAccessToken({ client, refreshToken: stored.refreshToken });
    return { drive: createLiveDrive(accessToken), status: "ready" };
  } catch (error) {
    if (error instanceof GoogleAuthError && error.needsReconnect) return { drive: null, status: "reconnect" };
    throw new Error("Google didn't answer. Try again in a minute.");
  }
}

/** Why there's no Drive folder, in words for the page. */
export function driveStatusHint(status: DriveStatus): string | null {
  if (status === "connect") return "Connect Google in Settings → Integrations to make project folders in Drive.";
  if (status === "reconnect") return "Google is connected without Drive. In Settings → Integrations, press Disconnect, then Connect and tick Drive.";
  return null;
}

/** The Drive status from the saved connection, without calling Google (for pages and buttons). */
export async function driveStatus(user: SessionUser): Promise<DriveStatus> {
  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  if (!client || !material) return "sample";
  const stored = await openToken((await cookies()).get(GOOGLE_TOKEN_COOKIE)?.value, user.id, material);
  if (!stored) return "connect";
  return canConvertDocs(stored.scope) ? "ready" : "reconnect";
}
