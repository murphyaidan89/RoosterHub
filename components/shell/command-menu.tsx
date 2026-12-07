"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownRight, Moon, Search, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { searchRecords, type SearchHit } from "@/app/actions/search";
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
 * ⌘K command bar: jump between sections, or search projects, clients, crew,
 * tasks, deliverables and invoices. Search runs on the server as the person,
 * so it only finds what their role can read.
 */
export function CommandMenu({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const sections = sectionsForRole(role);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);

  useEffect(() => {
    if (query.trim().length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      searchRecords(query).then((results) => live && setHits(results));
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);
  const shownHits = query.trim().length < 2 ? [] : hits;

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
        <CommandInput placeholder="Search projects, crew, tasks… or jump to a section" value={query} onValueChange={setQuery} />
        <CommandList>
          <CommandEmpty>No matches.</CommandEmpty>
          {[...new Set(shownHits.map((hit) => hit.group))].map((group) => (
            <CommandGroup key={group} heading={group}>
              {shownHits
                .filter((hit) => hit.group === group)
                .map((hit) => (
                  <CommandItem key={hit.href + hit.title} value={`${hit.title} ${hit.detail} ${query}`} onSelect={() => go(hit.href)}>
                    <CornerDownRight />
                    <span className="truncate">{hit.title}</span>
                    <span className="ml-auto truncate text-xs text-muted-foreground">{hit.detail}</span>
                  </CommandItem>
                ))}
            </CommandGroup>
          ))}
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
