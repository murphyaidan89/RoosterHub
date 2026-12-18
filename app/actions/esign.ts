"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { getEsignAdapter } from "@/integrations/esign";
import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import { leadershipSigns, SIGNATURE_KIND_LABELS } from "@/lib/esign/labels";

type Result = { ok: true; message: string; id?: string } | { ok: false; error: string };

const fail = (error: unknown): Result => ({ ok: false, error: error instanceof Error ? error.message : "Something went wrong." });

const requestSchema = z.object({
  projectId: z.string().min(1),
  kind: z.enum(["estimate", "sow", "freelancer_agreement", "talent_release", "location_release", "other"]),
  title: z.string().trim().min(2, "Give the document a name.").max(200),
  signerName: z.string().trim().min(2, "Who signs it?").max(120),
  signerEmail: z.string().trim().email("Add the signer's email address."),
  documentUrl: z.string().trim().url("The document link must start with https://").or(z.literal("")).optional(),
  clientId: z.string().optional().nullable(),
  crewId: z.string().optional().nullable(),
  note: z.string().trim().max(2000).optional(),
});

const missingTable = (error: unknown) => error instanceof Error && /signature_requests|schema cache|does not exist/i.test(error.message);
const PATCH_NEEDED = "E-signatures need the 18/12/2026 Supabase update run first (supabase-patch-archive-forecasts-esign.sql).";

/**
 * Sends a document for signature. Nothing leaves the hub yet: the email with
 * the signing link goes into Approvals for a person to check and send (rule 2).
 * Estimates and statements of work go to Leadership; releases and freelancer
 * agreements to any staff.
 */
export async function requestSignature(input: z.input<typeof requestSchema>): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can send documents for signature.");
    const data = requestSchema.parse(input);
    const store = getStore();
    const project = await store.get(actor.viewer, "projects", data.projectId);
    if (!project) throw new Error("Project not found.");
    const esign = getEsignAdapter();
    const token = esign.newToken();
    const request = await store
      .insert(actor, "signatureRequests", {
        projectId: project.id,
        clientId: data.clientId || (data.crewId ? null : project.clientId),
        crewId: data.crewId || null,
        kind: data.kind,
        title: data.title,
        signerName: data.signerName,
        signerEmail: data.signerEmail,
        documentUrl: data.documentUrl || null,
        status: "draft",
        token,
        provider: esign.provider,
        externalId: null,
        sentAt: null,
        viewedAt: null,
        signedAt: null,
        signedName: null,
        signerIp: null,
        note: data.note || null,
      })
      .catch((error: unknown) => {
        throw missingTable(error) ? new Error(PATCH_NEEDED) : error;
      });
    const link = esign.signingUrl(token);
    const first = data.signerName.split(" ")[0];
    const message = `Hi ${first},\n\nPlease review and sign the ${SIGNATURE_KIND_LABELS[data.kind].toLowerCase()} for ${project.name}: ${data.title}.\n\nOpen this private link to read it and sign online (it takes a minute, no account needed):\n${link}\n\n${data.note ? `${data.note}\n\n` : ""}Any questions, just reply to this email.\n\nThanks,\n${user.fullName}`;
    await store.insert(actor, "approvals", {
      agent: null,
      runId: null,
      kind: "signature",
      title: `Send for signature: ${data.title}`,
      summary: `${SIGNATURE_KIND_LABELS[data.kind]} to ${data.signerName} (${data.signerEmail}). The email holds their private signing link.`,
      payload: { signatureRequestId: request.id, to: data.signerEmail, subject: `Please sign: ${data.title}`, message },
      recordTable: "signatureRequests",
      recordId: request.id,
      projectId: project.id,
      audience: leadershipSigns(data.kind) ? "leadership" : "staff",
      assigneeId: user.id,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      aiGenerated: false,
    });
    revalidatePath("/", "layout");
    return { ok: true, id: request.id, message: leadershipSigns(data.kind) ? "Ready to send. Leadership approves it in Approvals, then the signing link goes out." : "Ready to send. Approve it in Approvals and the signing link goes out." };
  } catch (error) {
    return fail(error);
  }
}

/** Stops a request: the signing link no longer works and any unsent email is withdrawn. */
export async function cancelSignature(id: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can cancel a signature request.");
    const store = getStore();
    const request = await store.get(actor.viewer, "signatureRequests", id);
    if (!request) throw new Error("Signature request not found.");
    if (request.status === "signed") throw new Error("It's already signed, so it can't be cancelled.");
    await store.update(actor, "signatureRequests", id, { status: "cancelled" });
    const pending = (await store.list(actor.viewer, "approvals")).filter((row) => row.recordTable === "signatureRequests" && row.recordId === id && row.status === "pending");
    for (const approval of pending) await store.update(actor, "approvals", approval.id, { status: "rejected", decidedBy: user.id, decidedAt: new Date().toISOString() }).catch(() => undefined);
    revalidatePath("/", "layout");
    return { ok: true, message: "Cancelled. The signing link no longer works." };
  } catch (error) {
    return fail(error);
  }
}

/**
 * The signer isn't signed in to the hub, so their changes are written with the
 * service connection, credited to the first Leadership profile and named as
 * the signer in the activity log.
 */
async function signerActor(name: string): Promise<Actor> {
  const leader = (await getStore().systemList("profiles")).find((row) => row.role === "leadership" && row.active);
  if (!leader) throw new Error("Signing isn't available right now.");
  return { viewer: { id: leader.id, role: "leadership" }, name: `${name} (signer, via link)`, type: "person" };
}

async function findByToken(token: string) {
  if (!token || token.length < 16) return null;
  return (await getStore().systemList("signatureRequests")).find((row) => row.token === token) ?? null;
}

async function signerIp(): Promise<string | null> {
  const list = await headers();
  return list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || null;
}

async function tellTeam(actor: Actor, request: { createdBy: string | null; projectId: string | null; title: string }, title: string) {
  const store = getStore();
  const project = request.projectId ? (await store.systemList("projects")).find((row) => row.id === request.projectId) : null;
  const people = new Set([request.createdBy, project?.producerId].filter(Boolean) as string[]);
  for (const userId of people) {
    await store.systemInsert(actor, "notifications", { userId, kind: "system", title, body: request.title, href: request.projectId ? `/projects/${request.projectId}?tab=files` : null, readAt: null, aiGenerated: false }).catch(() => undefined);
  }
}

const signSchema = z.object({
  token: z.string().min(16),
  typedName: z.string().trim().min(2, "Type your full name to sign.").max(120),
  agree: z.literal(true, { message: "Tick the box to confirm you agree." }),
});

/** Public: the signer signs on /sign/[token]. */
export async function signDocument(input: z.input<typeof signSchema>): Promise<Result> {
  try {
    const data = signSchema.parse(input);
    const request = await findByToken(data.token);
    if (!request || request.status === "draft") throw new Error("This signing link isn't valid.");
    if (request.status === "signed") return { ok: true, message: "Already signed. Thank you!" };
    if (request.status === "cancelled" || request.status === "declined") throw new Error("This document is no longer waiting for a signature. Please contact the team.");
    const actor = await signerActor(data.typedName);
    await getStore().systemUpdate(actor, "signatureRequests", request.id, {
      status: "signed",
      signedAt: new Date().toISOString(),
      signedName: data.typedName,
      signerIp: await signerIp(),
      viewedAt: request.viewedAt ?? new Date().toISOString(),
    });
    await tellTeam(actor, request, `${data.typedName} signed`);
    return { ok: true, message: "Signed. Thank you! The team has been told, and you can close this page." };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Check the form." };
    return fail(error);
  }
}

const declineSchema = z.object({ token: z.string().min(16), reason: z.string().trim().max(1000).optional() });

/** Public: the signer says no, with an optional reason for the team. */
export async function declineDocument(input: z.input<typeof declineSchema>): Promise<Result> {
  try {
    const data = declineSchema.parse(input);
    const request = await findByToken(data.token);
    if (!request || request.status === "draft") throw new Error("This signing link isn't valid.");
    if (request.status === "signed") throw new Error("It's already signed.");
    if (request.status === "cancelled" || request.status === "declined") return { ok: true, message: "Noted. The team already knows." };
    const actor = await signerActor(request.signerName);
    await getStore().systemUpdate(actor, "signatureRequests", request.id, {
      status: "declined",
      note: [request.note, data.reason ? `Declined: ${data.reason}` : "Declined without a reason."].filter(Boolean).join("\n"),
    });
    await tellTeam(actor, request, `${request.signerName} declined to sign`);
    return { ok: true, message: "Thanks for letting us know. The team will be in touch." };
  } catch (error) {
    return fail(error);
  }
}

/** Public: the first time the signer opens the link. Called from the signing page. */
export async function markSignatureViewed(token: string): Promise<void> {
  const request = await findByToken(token).catch(() => null);
  if (!request || request.viewedAt || request.status !== "sent") return;
  const actor = await signerActor(request.signerName);
  await getStore().systemUpdate(actor, "signatureRequests", request.id, { status: "viewed", viewedAt: new Date().toISOString() }).catch(() => undefined);
}
