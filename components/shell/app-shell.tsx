"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";

import { Wordmark } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { CommandMenu } from "./command-menu";
import { RoleSwitcher } from "./role-switcher";
import { SidebarNav } from "./sidebar-nav";
import { ThemeToggle } from "./theme-toggle";
import { AskTheHub, Notifications, QuickAdd } from "./top-actions";
import type { Viewer } from "./types";
import { UserMenu } from "./user-menu";

/** The staff hub: left nav for every section the role can use, plus the global top bar. */
export function AppShell({
  viewer,
  demoMode,
  children,
}: {
  viewer: Viewer;
  demoMode: boolean;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
          <div className="flex h-14 items-center px-5">
            <Link href="/home" aria-label="Rooster Hub home">
              <Wordmark />
            </Link>
          </div>
          <SidebarNav role={viewer.role} />
          <div className="flex items-center gap-2.5 border-t border-sidebar-border px-4 py-3">
            <Avatar name={viewer.fullName} />
            <div className="min-w-0 text-xs">
              <div className="truncate font-medium text-foreground">{viewer.fullName}</div>
              <div className="truncate text-muted-foreground">{viewer.title ?? ROLE_LABELS[viewer.role]}</div>
            </div>
          </div>
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="bg-sidebar p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Sections of Rooster Hub</SheetDescription>
            <div className="flex h-14 items-center px-5">
              <Wordmark />
            </div>
            <SidebarNav role={viewer.role} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 sm:px-5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
            <div className="flex min-w-0 flex-1 items-center">
              <CommandMenu role={viewer.role} />
            </div>
            <div className="flex items-center gap-1">
              <AskTheHub />
              <QuickAdd />
              <Notifications />
              <ThemeToggle />
              {demoMode && (
                <div className="ml-1 hidden sm:block">
                  <RoleSwitcher viewer={viewer} />
                </div>
              )}
              <div className="ml-1.5">
                <UserMenu viewer={viewer} />
              </div>
            </div>
          </header>
          {demoMode && (
            <div className="border-b px-3 py-2 sm:hidden">
              <RoleSwitcher viewer={viewer} compact />
            </div>
          )}
          <main className="flex-1">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}
