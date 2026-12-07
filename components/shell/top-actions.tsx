"use client";

import { Bell, CalendarOff, CheckCheck, Contact, Folder, ListTodo, Plus, Receipt, Sparkles } from "lucide-react";

import { AiLabel } from "@/components/ai/ai-label";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const QUICK_ADD = [
  { label: "Task", icon: ListTodo, milestone: "M5" },
  { label: "Project", icon: Folder, milestone: "M5" },
  { label: "Contact", icon: Contact, milestone: "M4" },
  { label: "Expense", icon: Receipt, milestone: "Phase 2" },
  { label: "Leave request", icon: CalendarOff, milestone: "Phase 1" },
];

/** Quick add (+): staff only. Each item lights up when its module is built. */
export function QuickAdd() {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Quick add">
              <Plus />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Quick add</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Create</DropdownMenuLabel>
        {QUICK_ADD.map(({ label, icon: Icon, milestone }) => (
          <DropdownMenuItem key={label} disabled>
            <Icon /> {label}
            <DropdownMenuShortcut>{milestone}</DropdownMenuShortcut>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Notifications centre: mentions, approvals, review comments and overdue items (M2). */
export function Notifications() {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Notifications">
              <Bell />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Notifications</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <span className="text-sm font-medium">Notifications</span>
        </div>
        <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
          <span className="flex size-9 items-center justify-center rounded-full bg-secondary">
            <CheckCheck className="size-4 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium">You&apos;re all caught up</p>
          <p className="text-xs text-muted-foreground">
            @mentions, approvals, review comments and overdue items will land here once the shared tables arrive in M2.
          </p>
        </div>
        <DropdownMenuSeparator className="m-0" />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Ask the Hub: chat over hub data, answered with the asker's own permissions (M11). */
export function AskTheHub({ compact = false }: { compact?: boolean }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5" data-testid="ask-the-hub">
          <Sparkles className="text-brand" />
          {!compact && <span className="hidden md:inline">Ask the Hub</span>}
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0">
        <div className="flex items-center gap-2 border-b px-5 py-4">
          <SheetTitle className="text-base">Ask the Hub</SheetTitle>
          <AiLabel />
        </div>
        <SheetDescription className="sr-only">Ask questions about projects, shoots, crew and money.</SheetDescription>
        <div className="flex flex-1 flex-col justify-end gap-4 p-5">
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Coming in M11</p>
            <p className="mt-1">
              Ask things like &ldquo;Which shoots this week have a bad forecast?&rdquo; or &ldquo;What&apos;s waiting on
              the client at Kilbrannagh?&rdquo;. Answers come from hub data, link to the records used, and only ever
              use what you&apos;re allowed to see.
            </p>
          </div>
          <Input disabled placeholder="Ask anything about your work…" />
          <p className="text-[11px] text-muted-foreground">Answers are written by AI and labelled as such.</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
