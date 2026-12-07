"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Milestone, Moon, Search, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import type { Role } from "@/lib/auth/roles";
import { NAV_GROUPS, sectionsForRole } from "@/lib/nav/sections";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { ICONS } from "./icons";

/**
 * ⌘K command bar. In M0 it jumps between sections; record search (projects,
 * clients, crew, tasks, invoices), scoped by role, arrives with the shared
 * data table in M2.
 */
export function CommandMenu({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const sections = sectionsForRole(role);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="command-trigger"
        className="flex h-8 w-full max-w-sm cursor-pointer items-center gap-2 rounded-md border bg-background px-2.5 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-accent/60 dark:bg-input/20"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Search or jump to…</span>
        <Kbd>⌘K</Kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Jump to a section, or type a command…" />
        <CommandList>
          <CommandEmpty>
            No matches. Searching projects, clients, crew and invoices arrives in M2.
          </CommandEmpty>
          {NAV_GROUPS.map((group) => {
            const items = sections.filter((section) => section.group === group);
            if (items.length === 0) return null;
            return (
              <CommandGroup key={group} heading={group}>
                {items.map((section) => {
                  const Icon = ICONS[section.icon];
                  return (
                    <CommandItem
                      key={section.id}
                      value={section.title}
                      onSelect={() => go(section.href)}
                    >
                      <Icon />
                      <span>{section.title}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            );
          })}
          <CommandSeparator />
          <CommandGroup heading="Commands">
            <CommandItem value="Build roadmap milestones" onSelect={() => go("/roadmap")}>
              <Milestone />
              <span>Open the build roadmap</span>
            </CommandItem>
            <CommandItem
              value="Toggle theme dark light mode"
              onSelect={() => {
                setTheme(resolvedTheme === "dark" ? "light" : "dark");
                setOpen(false);
              }}
            >
              {resolvedTheme === "dark" ? <Sun /> : <Moon />}
              <span>Switch to {resolvedTheme === "dark" ? "light" : "dark"} mode</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
