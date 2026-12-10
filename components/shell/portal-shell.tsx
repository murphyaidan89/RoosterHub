"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Wordmark } from "@/components/brand/logo";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { PortalPage } from "@/lib/nav/sections";
import { cn } from "@/lib/utils";
import { ICONS } from "./icons";
import { RoleSwitcher } from "./role-switcher";
import { ThemeToggle } from "./theme-toggle";
import { AskTheHub, Notifications } from "./top-actions";
import type { Viewer } from "./types";
import { UserMenu } from "./user-menu";

/**
 * Lighter shell for the client and freelancer portals: no internal nav, no
 * command bar over internal data, just the pages that person can use.
 */
export function PortalShell({
  viewer,
  demoMode,
  portalName,
  pages,
  children,
}: {
  viewer: Viewer;
  demoMode: boolean;
  portalName: string;
  pages: readonly PortalPage[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const root = pages[0]?.href;

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
            <Link href={root ?? "/"} aria-label={`${portalName} home`}>
              <Wordmark name="Maverick Social" suffix={portalName} />
            </Link>
            <div className="ml-auto flex items-center gap-1.5">
              <AskTheHub
                compact
                suggestions={
                  viewer.role === "client"
                    ? ["What's waiting on me?", "When are our next shoots?", "Which deliverables are in progress?", "Which invoices are unpaid?"]
                    : ["When is my next shoot?", "What's the weather for my next shoot?", "Which deliverables are in progress?"]
                }
              />
              <Notifications />
              <ThemeToggle />
              {demoMode && (
                <div className="hidden sm:block">
                  <RoleSwitcher viewer={viewer} compact />
                </div>
              )}
              <UserMenu viewer={viewer} />
            </div>
          </div>
          <nav aria-label={portalName} className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 sm:px-5">
            {pages.map((page) => {
              const Icon = ICONS[page.icon];
              const active = page.href === root ? pathname === page.href : pathname.startsWith(page.href);
              return (
                <Link
                  key={page.id}
                  href={page.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-10 shrink-0 items-center gap-2 px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground",
                    active &&
                      "text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-highlight",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {page.title}
                </Link>
              );
            })}
          </nav>
        </header>
        {demoMode && (
          <div className="border-b px-4 py-2 sm:hidden">
            <RoleSwitcher viewer={viewer} compact />
          </div>
        )}
        <main className="flex-1">{children}</main>
      </div>
    </TooltipProvider>
  );
}
