import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

import type { SessionUser } from "@/lib/auth/session";
import { buildMimeMessage, type DraftEmail } from "./mime";
import { canConvertDocs, canDraftEmail, canEditCalendar, GoogleAuthError, googleClientFromEnv, refreshAccessToken } from "./oauth";
import { defaultKeyMaterial, GOOGLE_TOKEN_COOKIE, openToken } from "./token-store";

export type { DraftEmail, MailAttachment } from "./mime";

/**
 * What the hub can put into the connected person's Google account on their
 * behalf: a Gmail draft (never a sent email) and a PDF made from a Word file
 * via Drive. The mock keeps every flow working with no Google keys.
 */
export interface GoogleOutbox {
  readonly source: "mock" | "live";
  createDraft(email: DraftEmail): Promise<{ id: string; url: string }>;
  /** Word (.docx) → PDF using Google's converter. Throws when it isn't available. */
  docxToPdf(docx: Uint8Array, name: string): Promise<Uint8Array>;
  /** PowerPoint (.pptx) → a new, editable Google Slides file in the person's Drive (drive.file). */
  uploadAsSlides(pptx: Uint8Array, name: string, folderId?: string | null): Promise<{ id: string; url: string }>;
}

export class OutboxUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutboxUnavailable";
  }
}

export const mockOutbox: GoogleOutbox = {
  source: "mock",
  async createDraft(email) {
    return { id: `sample-draft-${Date.now().toString(36)}-${email.to.length}`, url: "https://mail.google.com/mail/#drafts" };
  },
  async docxToPdf() {
    throw new OutboxUnavailable("Connect Google to turn a Word template into a PDF.");
  },
  async uploadAsSlides() {
    throw new OutboxUnavailable("Connect Google to make Google Slides.");
  },
};

const GMAIL_UPLOAD = "https://gmail.googleapis.com/upload/gmail/v1/users/me/drafts?uploadType=media";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
const DRIVE_UPLOAD_LINK = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true";
const PPTX_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** One multipart/related body: JSON metadata, then the file. */
function multipart(metadata: object, contentType: string, bytes: Uint8Array): { body: Uint8Array<ArrayBuffer>; type: string } {
  const boundary = `rooster-${crypto.randomUUID()}`;
  const head = Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { body: new Uint8Array(Buffer.concat([head, Buffer.from(bytes), tail])), type: `multipart/related; boundary=${boundary}` };
}
const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";

async function ok(response: Response, what: string): Promise<Response> {
  if (response.ok) return response;
  const detail = await response.text().catch(() => "");
  const reason = detail.match(/"message":\s*"([^"]+)"/)?.[1];
  throw new Error(`Google couldn't ${what} (${response.status}${reason ? `: ${reason}` : ""}).`);
}

export function createLiveOutbox(accessToken: string, fetchImpl: typeof fetch = fetch): GoogleOutbox {
  const auth = { Authorization: `Bearer ${accessToken}` };
  return {
    source: "live",
    async createDraft(email) {
      const response = await ok(
        await fetchImpl(GMAIL_UPLOAD, {
          method: "POST",
          headers: { ...auth, "Content-Type": "message/rfc822" },
          body: buildMimeMessage(email),
          cache: "no-store",
        }),
        "save the draft",
      );
      const body = z.object({ id: z.string(), message: z.object({ id: z.string() }).loose().optional() }).loose().parse(await response.json());
      const messageId = body.message?.id;
      return { id: body.id, url: messageId ? `https://mail.google.com/mail/#drafts?compose=${messageId}` : "https://mail.google.com/mail/#drafts" };
    },
    async docxToPdf(docx, name) {
      const boundary = `rooster-${crypto.randomUUID()}`;
      const metadata = JSON.stringify({ name: `${name} (Rooster temporary copy)`, mimeType: "application/vnd.google-apps.document" });
      const head = Buffer.from(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n`,
      );
      const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
      const uploaded = await ok(
        await fetchImpl(DRIVE_UPLOAD, {
          method: "POST",
          headers: { ...auth, "Content-Type": `multipart/related; boundary=${boundary}` },
          body: Buffer.concat([head, Buffer.from(docx), tail]),
          cache: "no-store",
        }),
        "read the Word template",
      );
      const { id } = z.object({ id: z.string() }).parse(await uploaded.json());
      try {
        const exported = await ok(
          await fetchImpl(`${DRIVE_FILES}/${encodeURIComponent(id)}/export?mimeType=application/pdf`, { headers: auth, cache: "no-store" }),
          "make the PDF",
        );
        return new Uint8Array(await exported.arrayBuffer());
      } finally {
        // The copy in Drive was only needed for the conversion.
        await fetchImpl(`${DRIVE_FILES}/${encodeURIComponent(id)}`, { method: "DELETE", headers: auth }).catch(() => undefined);
      }
    },
    async uploadAsSlides(pptx, name, folderId) {
      // Asking for the Google Slides type makes Drive convert the PowerPoint on upload.
      const metadata = { name, mimeType: "application/vnd.google-apps.presentation", ...(folderId ? { parents: [folderId] } : {}) };
      const { body, type } = multipart(metadata, PPTX_TYPE, pptx);
      const uploaded = await ok(
        await fetchImpl(DRIVE_UPLOAD_LINK, { method: "POST", headers: { ...auth, "Content-Type": type }, body, cache: "no-store" }),
        "make the Google Slides file",
      );
      const { id, webViewLink } = z.object({ id: z.string(), webViewLink: z.string().optional() }).parse(await uploaded.json());
      return { id, url: webViewLink ?? `https://docs.google.com/presentation/d/${encodeURIComponent(id)}/edit` };
    },
  };
}

/**
 * ready: drafts go to Gmail. sample: no Google keys, so drafts are simulated.
 * connect: keys set but this person hasn't connected Google in this browser.
 * reconnect: connected before drafts existed (or Google refused the saved sign-in).
 */
export type OutboxStatus = "ready" | "sample" | "connect" | "reconnect";

export type OutboxConnection = {
  outbox: GoogleOutbox;
  status: OutboxStatus;
  /** Drive conversion allowed (Word template → PDF). */
  canConvert: boolean;
  accountEmail: string | null;
};

/** Reads the saved Google connection without calling Google (for buttons and hints). */
export async function outboxStatus(user: SessionUser): Promise<{ status: OutboxStatus; canConvert: boolean }> {
  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  if (!client || !material) return { status: "sample", canConvert: false };
  const stored = await openToken((await cookies()).get(GOOGLE_TOKEN_COOKIE)?.value, user.id, material);
  if (!stored) return { status: "connect", canConvert: false };
  return { status: canDraftEmail(stored.scope) ? "ready" : "reconnect", canConvert: canConvertDocs(stored.scope) };
}

/** What Settings → Integrations shows about this person's Google connection, without calling Google. */
export async function googleConnectionSummary(user: SessionUser): Promise<{
  configured: boolean;
  connected: boolean;
  accountEmail: string | null;
  connectedAt: string | null;
  calendarEdit: boolean;
  drafts: boolean;
  pdfs: boolean;
}> {
  const none = { connected: false, accountEmail: null, connectedAt: null, calendarEdit: false, drafts: false, pdfs: false };
  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  if (!client || !material) return { configured: false, ...none };
  const stored = await openToken((await cookies()).get(GOOGLE_TOKEN_COOKIE)?.value, user.id, material);
  if (!stored) return { configured: true, ...none };
  return {
    configured: true,
    connected: true,
    accountEmail: stored.email,
    connectedAt: stored.connectedAt,
    calendarEdit: canEditCalendar(stored.scope),
    drafts: canDraftEmail(stored.scope),
    pdfs: canConvertDocs(stored.scope),
  };
}

/**
 * The outbox for this person. It uses their real account whenever they have
 * connected it with the right permission, even if Home shows sample data,
 * because they asked for this action themselves.
 */
export async function getGoogleOutbox(user: SessionUser): Promise<OutboxConnection> {
  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  if (!client || !material) return { outbox: mockOutbox, status: "sample", canConvert: false, accountEmail: null };
  const stored = await openToken((await cookies()).get(GOOGLE_TOKEN_COOKIE)?.value, user.id, material);
  if (!stored) return { outbox: mockOutbox, status: "connect", canConvert: false, accountEmail: null };
  const drafts = canDraftEmail(stored.scope);
  const convert = canConvertDocs(stored.scope);
  if (!drafts && !convert) return { outbox: mockOutbox, status: "reconnect", canConvert: false, accountEmail: stored.email };
  try {
    const accessToken = await refreshAccessToken({ client, refreshToken: stored.refreshToken });
    return { outbox: createLiveOutbox(accessToken), status: drafts ? "ready" : "reconnect", canConvert: convert, accountEmail: stored.email };
  } catch (error) {
    if (error instanceof GoogleAuthError && error.needsReconnect) return { outbox: mockOutbox, status: "reconnect", canConvert: false, accountEmail: stored.email };
    throw new Error("Google didn't answer. Try again in a minute.");
  }
}
