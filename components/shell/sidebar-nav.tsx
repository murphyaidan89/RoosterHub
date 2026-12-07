"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Milestone } from "lucide-react";

import { NAV_GROUPS, sectionsForRole, type NavGroup } from "@/lib/nav/sections";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { ICONS } from "./icons";

/** A quiet colour per nav group: a dot by the heading and the active icon. */
const GROUP_TONE: Record<NavGroup, { dot: string; icon: string }> = {
  Work: { dot: "bg-highlight", icon: "text-highlight group-hover:text-highlight" },
  Make: { dot: "bg-success", icon: "text-success group-hover:text-success" },
  Business: { dot: "bg-info", icon: "text-info group-hover:text-info" },
  Studio: { dot: "bg-agent", icon: "text-agent group-hover:text-agent" },
};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  const sections = sectionsForRole(role);

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4">
      {NAV_GROUPS.map((group) => {
        const items = sections.filter((section) => section.group === group);
        if (items.length === 0) return null;
        return (
          <div key={group} className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2 px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span className={cn("size-1.5 rounded-full", GROUP_TONE[group].dot)} aria-hidden />
              {group}
            </div>
            {items.map((section) => {
              const Icon = ICONS[section.icon];
              const active = isActive(pathname, section.href);
              return (
                <Link
                  key={section.id}
                  href={section.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    active && "bg-sidebar-accent text-sidebar-accent-foreground",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-sidebar-accent-foreground",
                      active && GROUP_TONE[group].icon,
                    )}
                    aria-hidden
                  />
                  <span className="truncate">{section.title}</span>
                </Link>
              );
            })}
          </div>
        );
      })}

      <div className="mt-auto flex flex-col gap-0.5 border-t border-sidebar-border pt-3">
        <Link
          href="/roadmap"
          onClick={onNavigate}
          aria-current={isActive(pathname, "/roadmap") ? "page" : undefined}
          className={cn(
            "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            isActive(pathname, "/roadmap") && "bg-sidebar-accent text-sidebar-accent-foreground",
          )}
        >
          <Milestone className="size-4 text-muted-foreground" aria-hidden />
          Build roadmap
        </Link>
      </div>
    </nav>
  );
}
