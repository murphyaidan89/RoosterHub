"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarOff, Clock, ListTodo, Loader2, Receipt, RefreshCw } from "lucide-react";

import { runDigest } from "@/app/actions/agents";
import { completeCheckIn, snoozeCheckIn } from "@/app/actions/home";
import { AiLabel } from "@/components/ai/ai-label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Prose } from "@/components/ui/prose";
import { formatDate } from "@/lib/dates";
import { optionsFor } from "@/lib/labels";
import { QuickDialog, type QuickKind } from "./quick-forms";

/** The morning digest, written by the digest agent from your records. */
export function DigestCard({ text }: { text: string }) {
  const router = useRouter();
  const [body, setBody] = useState(text);
  const [pending, start] = useTransition();
  return (
    <Card className="flex flex-col gap-3 p-5" data-testid="digest">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          Your morning digest <AiLabel />
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Refresh digest"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await runDigest();
              if (result.ok) setBody(result.message);
              router.refresh();
            })
          }
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
        </Button>
      </div>
      <Prose text={body} />
    </Card>
  );
}

export type CheckInTask = { id: string; title: string; projectName: string; status: string; due: string | null };

/** Monday and Friday: confirm or fix your task statuses in one go. */
export function CheckInCard({ checkInId, kind, tasks }: { checkInId: string; kind: "monday" | "friday"; tasks: CheckInTask[] }) {
  const router = useRouter();
  const [statuses, setStatuses] = useState<Record<string, string>>(Object.fromEntries(tasks.map((task) => [task.id, task.status])));
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card className="flex flex-col gap-3 border-highlight/50 p-5" data-testid="check-in">
      <div>
        <h2 className="text-sm font-semibold">{kind === "monday" ? "Monday check-in" : "Friday check-in"}</h2>
        <p className="text-sm text-muted-foreground">Two minutes: is each of these still right? Change any that have moved on.</p>
      </div>
      <ul className="flex flex-col divide-y">
        {tasks.map((task) => (
          <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span className="min-w-0">
              <span className="font-medium">{task.title}</span>
              <span className="block text-xs text-muted-foreground">
                {task.projectName}
                {task.due ? ` · due ${formatDate(task.due)}` : ""}
              </span>
            </span>
            <Select aria-label={`Status of ${task.title}`} className="h-8 w-auto text-xs" value={statuses[task.id]} onChange={(e) => setStatuses((prev) => ({ ...prev, [task.id]: e.target.value }))}>
              {optionsFor("taskStatus").map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await completeCheckIn({ checkInId, changes: Object.entries(statuses).map(([taskId, status]) => ({ taskId, status: status as "todo" })) });
              setMessage(result.ok ? result.message : result.error);
              router.refresh();
            })
          }
        >
          All correct, done
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await snoozeCheckIn(checkInId);
              router.refresh();
            })
          }
        >
          Later
        </Button>
      </div>
    </Card>
  );
}

export function QuickActions() {
  const [open, setOpen] = useState<QuickKind | null>(null);
  const items: { kind: QuickKind; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { kind: "task", label: "Add a task", icon: ListTodo },
    { kind: "time", label: "Log time", icon: Clock },
    { kind: "leave", label: "Request leave", icon: CalendarOff },
    { kind: "expense", label: "Claim an expense", icon: Receipt },
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="quick-actions">
        {items.map(({ kind, label, icon: Icon }) => (
          <Button key={kind} variant="outline" className="h-auto justify-start gap-2 py-3" onClick={() => setOpen(kind)}>
            <Icon className="size-4 text-muted-foreground" /> {label}
          </Button>
        ))}
      </div>
      <QuickDialog kind={open} onClose={() => setOpen(null)} />
    </>
  );
}
