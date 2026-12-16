"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CalendarOff, CheckCheck, Clock, Folder, ListTodo, Loader2, Plus, Receipt, Send, Sparkles } from "lucide-react";

import { askHub } from "@/app/actions/agents";
import { markNotificationsRead, myNotifications, type NotificationItem } from "@/app/actions/home";
import { AiLabel } from "@/components/ai/ai-label";
import { QuickDialog, type QuickKind } from "@/components/home/quick-forms";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Quick add (+): staff only. */
export function QuickAdd() {
  const router = useRouter();
  const [open, setOpen] = useState<QuickKind | null>(null);
  const items: { kind: QuickKind; label: string; icon: React.ComponentType }[] = [
    { kind: "task", label: "Task", icon: ListTodo },
    { kind: "time", label: "Time", icon: Clock },
    { kind: "expense", label: "Expense", icon: Receipt },
    { kind: "leave", label: "Leave request", icon: CalendarOff },
  ];
  return (
    <>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Quick add" data-testid="quick-add">
                <Plus />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Quick add</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Create</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => router.push("/projects/new")}>
            <Folder /> New Project
          </DropdownMenuItem>
          {items.map(({ kind, label, icon: Icon }) => (
            <DropdownMenuItem key={kind} onSelect={() => setOpen(kind)}>
              <Icon /> {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <QuickDialog kind={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** Notifications centre: mentions, approvals, review comments, reminders and agent alerts. */
export function Notifications() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [pending, start] = useTransition();
  const unread = items?.filter((item) => !item.read) ?? [];
  const load = () => start(async () => setItems(await myNotifications()));

  return (
    <DropdownMenu onOpenChange={(open) => open && load()}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Notifications" data-testid="notifications">
              <Bell />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Notifications</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <span className="text-sm font-medium">Notifications</span>
          {unread.length > 0 && (
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() =>
                start(async () => {
                  await markNotificationsRead(unread.map((item) => item.id));
                  setItems((prev) => prev?.map((item) => ({ ...item, read: true })) ?? null);
                })
              }
            >
              Mark all read
            </button>
          )}
        </div>
        {items === null || (pending && !items.length) ? (
          <div className="flex justify-center p-6">
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
            <span className="flex size-9 items-center justify-center rounded-full bg-secondary">
              <CheckCheck className="size-4 text-muted-foreground" />
            </span>
            <p className="text-sm font-medium">You&apos;re all caught up</p>
          </div>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={cn("flex w-full flex-col gap-0.5 px-3 py-2.5 text-left text-sm hover:bg-accent", !item.read && "bg-highlight-soft/40")}
                  onClick={() =>
                    start(async () => {
                      if (!item.read) await markNotificationsRead([item.id]);
                      if (item.href) router.push(item.href);
                    })
                  }
                >
                  <span className="flex items-center gap-2 font-medium">
                    {!item.read && <span className="size-1.5 shrink-0 rounded-full bg-highlight" />}
                    {item.title}
                    {item.ai && <AiLabel />}
                  </span>
                  {item.body && <span className="text-xs text-muted-foreground">{item.body}</span>}
                  <span className="text-[11px] text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <DropdownMenuSeparator className="m-0" />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type Message = { role: "user" | "assistant"; text: string; sources?: { label: string; href: string }[] };

const SUGGESTIONS = ["Which shoots this week have a bad forecast?", "What tasks are overdue?", "Which invoices are unpaid?", "Who are our drone pilots?"];

/** Ask the Hub: chat over hub data, answered with the asker's own permissions. */
export function AskTheHub({ compact = false, suggestions = SUGGESTIONS }: { compact?: boolean; suggestions?: string[] }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, start] = useTransition();
  const ask = (text: string) => {
    const q = text.trim();
    if (!q) return;
    setQuestion("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    start(async () => {
      const result = await askHub(q);
      setMessages((prev) => [...prev, result.ok ? { role: "assistant", text: result.answer, sources: result.sources } : { role: "assistant", text: result.error }]);
    });
  };
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5" data-testid="ask-the-hub">
          <Sparkles className="text-agent" />
          {!compact && <span className="hidden md:inline">Ask the Hub</span>}
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0">
        <div className="flex items-center gap-2 border-b px-5 py-4">
          <SheetTitle className="text-base">Ask the Hub</SheetTitle>
          <AiLabel />
        </div>
        <SheetDescription className="sr-only">Ask questions about projects, shoots, crew and money.</SheetDescription>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-5" data-testid="ask-messages">
          {messages.length === 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">Answers come from the hub, link to the records used and only use what you&apos;re allowed to see.</p>
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" className="rounded-md border px-3 py-2 text-left text-sm hover:bg-accent" onClick={() => ask(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          )}
          {messages.map((message, index) => (
            <div key={index} data-testid={message.role === "assistant" ? "hub-answer" : undefined} className={cn("max-w-[90%] rounded-lg px-3 py-2 text-sm", message.role === "user" ? "self-end bg-secondary" : "self-start border")}>
              {message.role === "assistant" && <AiLabel className="mb-1" />}
              <p className="whitespace-pre-line">{message.text}</p>
              {message.sources && message.sources.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {message.sources.map((source) => (
                    <Link key={source.href + source.label} href={source.href} className="rounded bg-info-soft px-1.5 py-0.5 text-[11px] text-info hover:underline">
                      {source.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        </div>
        <form
          className="flex gap-2 border-t p-4"
          onSubmit={(event) => {
            event.preventDefault();
            ask(question);
          }}
        >
          <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask anything about your work…" aria-label="Question" />
          <Button type="submit" size="icon" disabled={pending || !question.trim()} aria-label="Ask">
            <Send className="size-4" />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
