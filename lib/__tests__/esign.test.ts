import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { hubEsign } from "@/integrations/esign";
import { mockEmail } from "@/integrations/email";
import { applyApproval, rejectApproval } from "@/lib/approvals/effects";
import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import { getStore } from "@/lib/db";
import { resetMemoryStoreForTests } from "@/lib/db/memory-store";

const viewer = (role: Role) => ({ id: demoUserForRole(role).id, role });
const actor = (role: Role) => ({ viewer: viewer(role), name: demoUserForRole(role).fullName, type: "person" as const });

async function draftRequest() {
  const store = getStore();
  const lead = actor("leadership");
  const request = await store.insert(lead, "signatureRequests", {
    projectId: "pr-kil-summer", clientId: "cl-kilbrannagh", crewId: null, kind: "sow", title: "SOW", signerName: "Aoife Brennan", signerEmail: "aoife@kilbrannagh.example",
    documentUrl: null, status: "draft", token: hubEsign.newToken(), provider: "hub", externalId: null, sentAt: null, viewedAt: null, signedAt: null, signedName: null, signerIp: null, note: null,
  });
  const approval = await store.insert(lead, "approvals", {
    agent: null, runId: null, kind: "signature", title: "Send for signature: SOW", summary: "", payload: { signatureRequestId: request.id, to: request.signerEmail, subject: "Please sign", message: "Hi" },
    recordTable: "signatureRequests", recordId: request.id, projectId: "pr-kil-summer", audience: "leadership", assigneeId: null, status: "approved", decidedBy: lead.viewer.id, decidedAt: null, aiGenerated: false,
  });
  return { store, lead, request, approval };
}

describe("e-signatures", () => {
  it("makes long unguessable tokens and a link on the hub's /sign page", () => {
    const token = hubEsign.newToken();
    expect(token.length).toBeGreaterThanOrEqual(30);
    expect(hubEsign.newToken()).not.toBe(token);
    expect(hubEsign.signingUrl(token)).toMatch(new RegExp(`/sign/${token}$`));
  });

  it("only sends the signing link once a person approves it", async () => {
    resetMemoryStoreForTests();
    const { store, lead, request, approval } = await draftRequest();
    expect((await store.get(lead.viewer, "signatureRequests", request.id))?.status).toBe("draft");
    const message = await applyApproval(approval, lead, { mailer: mockEmail });
    expect(message).toMatch(/Signing link is live/);
    const sent = await store.get(lead.viewer, "signatureRequests", request.id);
    expect(sent?.status).toBe("sent");
    expect(sent?.sentAt).toBeTruthy();
    resetMemoryStoreForTests();
  });

  it("cancels the request when the email is rejected", async () => {
    resetMemoryStoreForTests();
    const { store, lead, request, approval } = await draftRequest();
    await rejectApproval({ ...approval, status: "rejected" }, lead);
    expect((await store.get(lead.viewer, "signatureRequests", request.id))?.status).toBe("cancelled");
    resetMemoryStoreForTests();
  });

  it("keeps signature requests away from clients and freelancers", async () => {
    resetMemoryStoreForTests();
    const store = getStore();
    expect((await store.list(viewer("employee"), "signatureRequests")).length).toBeGreaterThan(0);
    await expect(store.list(viewer("client"), "signatureRequests")).resolves.toEqual([]);
    await expect(store.list(viewer("freelance"), "signatureRequests")).resolves.toEqual([]);
    resetMemoryStoreForTests();
  });
});
