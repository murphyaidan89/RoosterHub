import "server-only";

import { AGENTS } from "@/agents";
import type { ApprovalCardData } from "@/components/approvals/approval-card";
import type { Hub } from "@/lib/hub";
import type { Approval } from "@/lib/db/types";
import { outboxStatus } from "@/integrations/google/outbox";

/** Approvals whose approval sends an email, so they can go to Gmail drafts instead. */
const EMAIL_KINDS = new Set(["email", "crew_email", "client_message", "call_sheet", "move_shoot", "invoice_reminder", "estimate", "signature"]);

const RECORD_HREF: Record<string, (id: string) => string> = {
  shootDays: (id) => `/production/${id}`,
  callSheets: () => "/production",
  reviewRounds: (id) => `/reviews/${id}`,
  invoices: () => "/finance",
  freelancerInvoices: () => "/finance?tab=payables",
  decks: () => "/projects",
  leads: () => "/sales",
  leave: () => "/people?tab=leave",
  crewBookings: () => "/crew?tab=bookings",
  estimates: (id) => `/sales/estimates/${id}`,
  emailThreads: () => "/inbox",
};

/** Approvals as cards, with names resolved, for the viewer. */
export async function approvalCards(hub: Hub, filter: (approval: Approval) => boolean = () => true): Promise<ApprovalCardData[]> {
  const [approvals, projects, profiles, gmail] = await Promise.all([
    hub.load("approvals"),
    hub.load("projects"),
    hub.load("profiles"),
    hub.isStaff ? outboxStatus(hub.user).catch(() => null) : Promise.resolve(null),
  ]);
  const projectName = new Map(projects.map((project) => [project.id, project.name]));
  const personName = new Map(profiles.map((profile) => [profile.id, profile.fullName]));
  return approvals
    .filter(filter)
    .sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || b.createdAt.localeCompare(a.createdAt))
    .map((approval) => {
      const projectHref = approval.projectId ? `/projects/${approval.projectId}` : null;
      let recordHref = approval.recordTable && approval.recordId ? (RECORD_HREF[approval.recordTable]?.(approval.recordId) ?? null) : null;
      if (approval.recordTable === "decks" && approval.projectId) recordHref = `/projects/${approval.projectId}?tab=deck`;
      if (approval.recordTable === "signatureRequests" && approval.projectId) recordHref = `/projects/${approval.projectId}?tab=files`;
      if (approval.recordTable === "callSheets" && approval.payload.shootDayId) recordHref = `/production/${String(approval.payload.shootDayId)}`;
      return {
        id: approval.id,
        title: approval.title,
        summary: approval.summary,
        kind: approval.kind,
        status: approval.status,
        agentName: approval.agent ? (AGENTS.find((agent) => agent.id === approval.agent)?.name ?? approval.agent) : null,
        aiGenerated: approval.aiGenerated,
        createdAt: approval.createdAt,
        decidedAt: approval.decidedAt,
        decidedByName: approval.decidedBy ? (personName.get(approval.decidedBy) ?? null) : null,
        projectName: approval.projectId ? (projectName.get(approval.projectId) ?? null) : null,
        projectHref,
        recordHref,
        audience: approval.audience,
        payload: approval.payload as ApprovalCardData["payload"],
        canDecide: hub.isLeadership || approval.audience === "staff",
        gmail: EMAIL_KINDS.has(approval.kind) ? gmail?.status ?? null : null,
      };
    });
}
