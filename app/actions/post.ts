"use server";

import { revalidatePath } from "next/cache";

import { getFrameioAdapter } from "@/integrations/frameio";
import { currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";

type Result = { ok: true; message: string } | { ok: false; error: string };
const today = () => new Date().toISOString().slice(0, 10);

function fail(error: unknown): Result {
  return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
}

/**
 * The internal review gate (docs/modules/07): nothing goes to a client until
 * someone other than the editor signs it off and QC has passed. Sign-off
 * creates the next Frame.io review round and tells the client it's ready.
 */
export async function signOffAndSend(deliverableId: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can sign off cuts.");
    const store = getStore();
    const deliverable = await store.get(actor.viewer, "deliverables", deliverableId);
    if (!deliverable) throw new Error("Deliverable not found.");
    if (deliverable.editorId === user.id) throw new Error("Someone other than the editor needs to sign this off.");
    if (!deliverable.qcPassed) throw new Error("Tick QC passed first (spelling, captions, safe areas, loudness).");
    const rounds = (await store.list(actor.viewer, "reviewRounds")).filter((row) => row.deliverableId === deliverableId);
    const round = Math.max(0, ...rounds.map((row) => row.round)) + 1;
    const link = await (await getFrameioAdapter()).createReviewLink(deliverable);
    await store.insert(actor, "reviewRounds", {
      deliverableId,
      projectId: deliverable.projectId,
      round,
      frameioUrl: link.url,
      frameioId: link.id,
      status: "awaiting_client",
      sentOn: today(),
      internalSignedOffBy: user.id,
      decidedBy: null,
      decidedOn: null,
      tasksCreated: false,
    });
    await store.update(actor, "deliverables", deliverableId, {
      status: "client_review",
      internalApprovedBy: user.id,
      reviewRound: round,
      reviewSentOn: today(),
      version: deliverable.version + 1,
    });
    const project = await store.get(actor.viewer, "projects", deliverable.projectId);
    const clients = (await store.systemList("profiles")).filter((row) => row.role === "client" && row.clientId === project?.clientId);
    for (const client of clients) {
      await store.systemInsert(actor, "notifications", {
        userId: client.id,
        kind: "review",
        title: `${deliverable.title} is ready for your review`,
        body: `Round ${round}. Leave comments on the frame, then approve or ask for changes.`,
        href: "/portal/client/reviews",
        readAt: null,
        aiGenerated: false,
      });
    }
    revalidatePath("/", "layout");
    return { ok: true, message: `Signed off. Round ${round} is with the client.` };
  } catch (error) {
    return fail(error);
  }
}

/** Client decision on a review round (client portal). */
export async function decideReview(roundId: string, decision: "approved" | "changes_requested", note?: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    const store = getStore();
    const round = await store.get(actor.viewer, "reviewRounds", roundId);
    if (!round) throw new Error("Review not found.");
    if (round.status !== "awaiting_client") throw new Error("This round has already been decided.");
    await store.update(actor, "reviewRounds", roundId, { status: decision, decidedBy: user.fullName, decidedOn: today() });
    if (note?.trim()) {
      await store.insert(actor, "reviewComments", { roundId, projectId: round.projectId, author: user.fullName, timecode: "General", body: note.trim(), resolved: false, taskId: null });
    }
    await store.systemUpdate(actor, "deliverables", round.deliverableId, { status: decision === "approved" ? "approved" : "changes" });
    const project = (await store.systemList("projects")).find((row) => row.id === round.projectId);
    if (project?.producerId) {
      await store.systemInsert(actor, "notifications", {
        userId: project.producerId,
        kind: "review",
        title: decision === "approved" ? `${user.fullName} approved round ${round.round}` : `${user.fullName} asked for changes on round ${round.round}`,
        body: note?.trim() || null,
        href: "/reviews",
        readAt: null,
        aiGenerated: false,
      });
    }
    revalidatePath("/", "layout");
    return { ok: true, message: decision === "approved" ? "Approved. Thank you!" : "Thanks. The team will work through your notes." };
  } catch (error) {
    return fail(error);
  }
}

/** Client comment on a review round. */
export async function addReviewComment(roundId: string, timecode: string, body: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (!body.trim()) throw new Error("Write a comment first.");
    const store = getStore();
    const round = await store.get(actor.viewer, "reviewRounds", roundId);
    if (!round) throw new Error("Review not found.");
    await store.insert(actor, "reviewComments", { roundId, projectId: round.projectId, author: user.fullName, timecode: timecode.trim() || "General", body: body.trim().slice(0, 2000), resolved: false, taskId: null });
    revalidatePath("/", "layout");
    return { ok: true, message: "Comment added." };
  } catch (error) {
    return fail(error);
  }
}

/** Copies new Frame.io comments on a round's file into the hub (needs Frame.io connected). */
export async function pullFrameioComments(roundId: string): Promise<Result> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can sync comments.");
    const store = getStore();
    const round = await store.get(actor.viewer, "reviewRounds", roundId);
    if (!round) throw new Error("Review round not found.");
    const frameio = await getFrameioAdapter();
    if (!frameio.live) throw new Error("Connect Frame.io in Settings → Integrations to pull comments.");
    const found = await frameio.comments(round.frameioId);
    const existing = (await store.list(actor.viewer, "reviewComments")).filter((row) => row.roundId === roundId);
    let added = 0;
    for (const comment of found) {
      if (existing.some((row) => row.body === comment.body && row.timecode === comment.timecode)) continue;
      await store.insert(actor, "reviewComments", { roundId, projectId: round.projectId, author: comment.author, timecode: comment.timecode, body: comment.body, resolved: false, taskId: null });
      added += 1;
    }
    revalidatePath("/reviews", "layout");
    return { ok: true, message: added ? `${added} new comment${added === 1 ? "" : "s"} from Frame.io.` : "No new comments in Frame.io." };
  } catch (error) {
    return fail(error);
  }
}
