"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Mail, Pencil, X } from "lucide-react";

import { decideApproval } from "@/app/actions/approvals";
import { AiLabel } from "@/components/ai/ai-label";
import { StatusPill } from "@/components/data/pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/form";
import { formatDateTime } from "@/lib/dates";

export type ApprovalCardData = {
  id: string;
  title: string;
  summary: string;
  kind: string;
  status: string;
  agentName: string | null;
  aiGenerated: boolean;
  createdAt: string;
  decidedAt: string | null;
  decidedByName: string | null;
  projectName: string | null;
  projectHref: string | null;
  recordHref: string | null;
  audience: "staff" | "leadership";
  payload: { message?: string; subject?: string; to?: string | string[]; tasks?: string[]; recipients?: string[]; editedBy?: string };
  canDecide: boolean;
  /** Set when approving sends an email: whether it can go to the approver's Gmail drafts instead. */
  gmail: "ready" | "sample" | "connect" | "reconnect" | null;
};

/**
 * The approval card (docs/architecture.md → Shared UI): what an agent wants
 * to send or change, with approve, edit and reject. Nothing happens until a
 * person decides (CLAUDE.md rule 2).
 */
export function ApprovalCard({ approval, compact = false }: { approval: ApprovalCardData; compact?: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState(approval.payload.message ?? "");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const pendingDecision = approval.status === "pending";

  const decide = (decision: "approve" | "reject", delivery: "send" | "gmail_draft" = "send") =>
    startTransition(async () => {
      const response = await decideApproval({ id: approval.id, decision, delivery, message: approval.payload.message !== undefined ? message : undefined });
      setResult(response.ok ? { ok: true, text: response.message } : { ok: false, text: response.error });
      if (response.ok) {
        setEditing(false);
        router.refresh();
      }
    });

  return (
    <Card className="flex flex-col gap-3 p-5" data-testid="approval-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {approval.aiGenerated && <AiLabel label={approval.agentName ? `${approval.agentName} · AI` : "AI"} />}
            {approval.projectName && approval.projectHref && (
              <Link href={approval.projectHref} className="hover:text-foreground hover:underline">
                {approval.projectName}
              </Link>
            )}
            <span>{formatDateTime(approval.createdAt)}</span>
            {approval.audience === "leadership" && <span className="rounded bg-info-soft px-1.5 text-[10px] font-medium text-info">Leadership</span>}
          </div>
          <h3 className="font-semibold leading-snug">{approval.title}</h3>
        </div>
        <StatusPill set="approvalStatus" value={approval.status} />
      </div>
      <p className="text-sm text-muted-foreground">{approval.summary}</p>

      {!compact && approval.payload.tasks && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {approval.payload.tasks.map((task) => (
            <li key={task}>{task}</li>
          ))}
        </ul>
      )}
      {!compact && approval.payload.recipients && <p className="text-xs text-muted-foreground">To: {approval.payload.recipients.join(", ")}</p>}
      {!compact && approval.payload.message !== undefined && (
        <div className="rounded-md border bg-muted/30 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {approval.payload.to ? `To ${Array.isArray(approval.payload.to) ? approval.payload.to.join(", ") : approval.payload.to}` : "Message"}
              {approval.payload.subject ? ` · ${approval.payload.subject}` : ""}
            </span>
            {approval.aiGenerated && <span>Sent with an AI-assisted label</span>}
          </div>
          {editing ? (
            <Textarea value={message} onChange={(event) => setMessage(event.target.value)} className="min-h-40 bg-background" aria-label="Edit the message" />
          ) : (
            <p className="whitespace-pre-wrap text-sm">{message}</p>
          )}
          {approval.payload.editedBy && <p className="mt-2 text-xs text-muted-foreground">Edited by {approval.payload.editedBy}</p>}
        </div>
      )}

      {result && <p className={result.ok ? "rounded-md bg-success-soft px-3 py-2 text-sm text-success" : "rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"}>{result.text}</p>}

      {pendingDecision && approval.canDecide && (approval.gmail === "connect" || approval.gmail === "reconnect") && (
        <p className="text-xs text-muted-foreground">
          {approval.gmail === "connect" ? "To save drafts in Gmail, connect Google first: Settings → Integrations → Connect Google." : "To save drafts in Gmail, go to Settings → Integrations → Reconnect Google, and tick every box Google shows."}
        </p>
      )}
      {pendingDecision && approval.canDecide ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => decide("approve")} disabled={pending} data-testid="approve">
            <Check /> {editing ? "Approve with edits" : "Approve"}
          </Button>
          {approval.gmail && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => decide("approve", "gmail_draft")}
              disabled={pending}
              data-testid="approve-gmail-draft"
              title={
                approval.gmail === "connect"
                  ? "Connect Google in Settings → Integrations first"
                  : approval.gmail === "reconnect"
                    ? "Reconnect Google in Settings → Integrations to allow drafts"
                    : "Approve, and save the email in your Gmail drafts to check and send from Gmail"
              }
            >
              <Mail /> {editing ? "Approve with edits to Gmail drafts" : "Approve to Gmail drafts"}
            </Button>
          )}
          {approval.payload.message !== undefined && !editing && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)} disabled={pending}>
              <Pencil /> Edit
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => decide("reject")} disabled={pending} data-testid="reject">
            <X /> Reject
          </Button>
          {approval.recordHref && (
            <Link href={approval.recordHref} className="ml-auto text-xs text-muted-foreground hover:text-foreground hover:underline">
              Open the record
            </Link>
          )}
        </div>
      ) : pendingDecision ? (
        <p className="text-xs text-muted-foreground">Waiting on Leadership & Ops.</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {approval.status === "approved" ? "Approved" : "Rejected"}
          {approval.decidedByName ? ` by ${approval.decidedByName}` : ""}
          {approval.decidedAt ? ` · ${formatDateTime(approval.decidedAt)}` : ""}
        </p>
      )}
    </Card>
  );
}
