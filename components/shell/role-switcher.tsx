"use client";

import { useTransition } from "react";
import { ChevronsUpDown, Repeat } from "lucide-react";

import { signInAsDemoUser } from "@/lib/auth/actions";
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Viewer } from "./types";

/**
 * Demo mode only: one click to view the hub as another role. It signs in as
 * that demo user for real, so what you see is what the database allows that
 * person to see, not a UI filter.
 */
export function RoleSwitcher({ viewer, compact = false }: { viewer: Viewer; compact?: boolean }) {
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          data-testid="role-switcher"
          className="gap-2 border-dashed font-normal"
        >
          <Repeat className="text-highlight" />
          {!compact && <span className="hidden text-muted-foreground lg:inline">Viewing as</span>}
          <span className="font-medium">{ROLE_LABELS[viewer.role]}</span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Demo mode · switch role</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {DEMO_USERS.map((user) => (
          <DropdownMenuItem
            key={user.id}
            disabled={pending}
            data-testid={`switch-${user.role}`}
            onSelect={() => {
              if (user.id === viewer.id) return;
              startTransition(async () => {
                await signInAsDemoUser(user.id);
              });
            }}
            className={cn("items-start gap-3 py-2", user.id === viewer.id && "bg-accent/60")}
          >
            <Avatar name={user.fullName} className="mt-0.5" />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                {ROLE_LABELS[user.role]}
                {user.id === viewer.id && <span className="text-[11px] font-normal text-highlight">Current</span>}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {user.fullName} · {user.company ?? user.title}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
