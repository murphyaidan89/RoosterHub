"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { currentActor } from "@/lib/auth/actor";
import { gmailDraftEmail } from "@/integrations/email";
import { getGoogleOutbox } from "@/integrations/google/outbox";
import { applyApproval, rejectApproval } from "@/lib/approvals/effects";
import { getStore, PermissionError } from "@/lib/db";

const decisionSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
  /** The person's edits to the drafted message, if any. */
  message: z.string().max(10000).optional(),
  /** send: email it now. gmail_draft: save it in the approver's Gmail drafts to send from there. */
  delivery: z.enum(["send", "gmail_draft"]).default("send"),
});

export type DecisionResult = { ok: true; message: string } | { ok: false; error: string };

/** Approve (optionally with edits) or reject something in the approval queue. */
export async function decideApproval(input: z.input<typeof decisionSchema>): Promise<DecisionResult> {
  try {
    const { user, actor } = await currentActor();
    const parsed = decisionSchema.parse(input);
    const store = getStore();
    const viewer = { id: user.id, role: user.role };
    const approval = await store.get(viewer, "approvals", parsed.id);
    if (!approval) return { ok: false, error: "That approval doesn't exist or isn't yours to decide." };
    if (approval.status !== "pending") return { ok: false, error: "Someone has already decided this one." };

    // Check Gmail before anything changes, so a missing connection leaves the card as it was.
    let mailer: ReturnType<typeof gmailDraftEmail> | undefined;
    if (parsed.decision === "approve" && parsed.delivery === "gmail_draft") {
      const google = await getGoogleOutbox(user);
      if (google.status === "connect") return { ok: false, error: "Connect Google first (Settings → Integrations → Connect Google), then try again." };
      if (google.status === "reconnect") return { ok: false, error: "Google needs connecting again to allow drafts: Settings → Integrations → Reconnect Google, and tick every box Google shows." };
      mailer = gmailDraftEmail((email) => google.outbox.createDraft(email), google.outbox.source === "mock");
    }

    const edited = parsed.message !== undefined && parsed.message !== (approval.payload as { message?: string }).message;
    const payload = edited ? { ...approval.payload, message: parsed.message, editedBy: user.fullName } : approval.payload;
    const decided = await store.update(actor, "approvals", approval.id, {
      status: parsed.decision === "approve" ? "approved" : "rejected",
      decidedBy: user.id,
      decidedAt: new Date().toISOString(),
      payload,
    });

    let message = "Rejected. Nothing was sent or changed.";
    if (parsed.decision === "approve") {
      try {
        message = await applyApproval(decided, actor, { mailer });
      } catch (error) {
        // Put it back in the queue so nothing is lost (e.g. the email provider was down).
        await store.update(actor, "approvals", approval.id, { status: "pending", decidedBy: null, decidedAt: null, payload: approval.payload }).catch(() => undefined);
        throw error;
      }
    }
    else await rejectApproval(decided, actor);

    if (approval.runId) {
      await store.systemUpdate(actor, "agentRuns", approval.runId, { status: "succeeded" }).catch(() => undefined);
    }
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof PermissionError) return { ok: false, error: "Only Leadership & Ops can approve this one." };
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}
