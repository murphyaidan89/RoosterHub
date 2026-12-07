"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, Inbox } from "lucide-react";

import { convertEmail, draftEmailReply } from "@/app/actions/agents";
import { updateRecord } from "@/app/actions/records";
import { AiLabel } from "@/components/ai/ai-label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/form";
import { formatDateTime } from "@/lib/dates";
import { OPTIONS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type ThreadData = {
  id: string;
  subject: string;
  fromName: string;
  fromEmail: string;
  mailbox: string;
  snippet: string;
  body: string;
  receivedAt: string;
  clientId: string | null;
  projectId: string | null;
  unread: boolean;
  needsReply: boolean;
  summary: string | null;
  draftReply: string | null;
  status: string;
};

export function InboxView({ threads, clients, projects, canMakeLeads }: { threads: ThreadData[]; clients: Record<string, string>; projects: Record<string, string>; canMakeLeads: boolean }) {
  const router = useRouter();
  const [mailbox, setMailbox] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const shown = threads.filter((row) => (mailbox === "all" || row.mailbox === mailbox) && (showArchived || row.status !== "archived"));
  const [selectedId, setSelectedId] = useState<string | null>(shown[0]?.id ?? null);
  const selected = threads.find((row) => row.id === selectedId) ?? null;
  const [draft, setDraft] = useState<{ id: string | null; text: string }>({ id: selected?.id ?? null, text: selected?.draftReply ?? "" });
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (selected && draft.id !== selected.id) setDraft({ id: selected.id, text: selected.draftReply ?? "" });

  const open = (row: ThreadData) => {
    setSelectedId(row.id);
    setMessage(null);
    if (row.unread) start(async () => void (await updateRecord("emailThreads", row.id, { unread: false })));
  };
  const run = (fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) =>
    start(async () => {
      const result = await fn();
      setMessage(result.ok ? result.message : result.error);
      router.refresh();
    });

  return (
    <div className="grid min-h-[70vh] gap-4 lg:grid-cols-[22rem_1fr]">
      <Card className="flex flex-col overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b p-2">
          <Select aria-label="Mailbox" value={mailbox} onChange={(e) => setMailbox(e.target.value)} className="h-8 text-xs">
            <option value="all">All mailboxes</option>
            {OPTIONS.mailbox.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Button size="sm" variant={showArchived ? "secondary" : "ghost"} className="h-8 text-xs" onClick={() => setShowArchived((v) => !v)}>
            <Archive className="size-3.5" /> Archived
          </Button>
        </div>
        <ul className="flex-1 divide-y overflow-y-auto">
          {shown.map((row) => (
            <li key={row.id}>
              <button type="button" onClick={() => open(row)} className={cn("flex w-full flex-col gap-0.5 px-3 py-2.5 text-left hover:bg-accent", selectedId === row.id && "bg-secondary")}>
                <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className={cn("truncate", row.unread && "font-semibold text-foreground")}>{row.fromName}</span>
                  {formatDateTime(row.receivedAt).slice(0, 5)}
                </span>
                <span className={cn("truncate text-sm", row.unread && "font-semibold")}>{row.subject}</span>
                <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                  {row.needsReply && <span className="size-1.5 shrink-0 rounded-full bg-highlight" aria-label="Needs a reply" />}
                  {row.snippet}
                </span>
              </button>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="flex flex-col items-center gap-2 p-8 text-sm text-muted-foreground">
              <Inbox className="size-5" /> All clear.
            </li>
          )}
        </ul>
      </Card>

      {selected ? (
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">{selected.subject}</h2>
            <span className="text-sm text-muted-foreground">
              {selected.fromName} &lt;{selected.fromEmail}&gt; · {formatDateTime(selected.receivedAt)} · {OPTIONS.mailbox.find((o) => o.value === selected.mailbox)?.label}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select aria-label="Client" value={selected.clientId ?? ""} onChange={(e) => run(async () => ({ ...(await updateRecord("emailThreads", selected.id, { clientId: e.target.value || null })), message: "Linked." }))} className="h-8 w-auto text-xs">
              <option value="">No client</option>
              {Object.entries(clients).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            <Select aria-label="Project" value={selected.projectId ?? ""} onChange={(e) => run(async () => ({ ...(await updateRecord("emailThreads", selected.id, { projectId: e.target.value || null })), message: "Linked." }))} className="h-8 w-auto max-w-xs text-xs">
              <option value="">No project</option>
              {Object.entries(projects).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </div>
          {selected.summary && (
            <div className="rounded-md bg-agent-soft/60 p-3 text-sm">
              <div className="mb-1 flex items-center gap-2 text-xs font-medium">
                Summary <AiLabel />
              </div>
              {selected.summary}
            </div>
          )}
          <div className="whitespace-pre-line text-sm leading-relaxed">{selected.body}</div>
          <div className="flex flex-col gap-2 border-t pt-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              Reply {selected.draftReply && <AiLabel label="AI draft" />}
            </div>
            <Textarea rows={7} value={draft.text} onChange={(e) => setDraft({ id: selected.id, text: e.target.value })} placeholder="Write a reply, or edit the draft." />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={pending || !draft.text.trim()} onClick={() => run(() => draftEmailReply(selected.id, draft.text))}>
                Send for approval
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => convertEmail(selected.id, "task"))}>
                Make a task
              </Button>
              {canMakeLeads && (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => convertEmail(selected.id, "lead"))}>
                  Make a lead
                </Button>
              )}
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(async () => ({ ...(await updateRecord("emailThreads", selected.id, { status: "archived", needsReply: false })), message: "Archived." }))}>
                <Archive className="size-3.5" /> Archive
              </Button>
            </div>
            {message && <p className="text-sm text-muted-foreground">{message}</p>}
          </div>
        </Card>
      ) : (
        <Card className="flex items-center justify-center p-10 text-sm text-muted-foreground">Choose an email.</Card>
      )}
    </div>
  );
}
