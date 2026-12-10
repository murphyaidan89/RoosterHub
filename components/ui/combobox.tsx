"use client";

import * as React from "react";
import { Command as CommandPrimitive } from "cmdk";
import { Check, ChevronDown, Loader2, Plus, Search, X } from "lucide-react";

import { TonePill } from "@/components/data/pill";
import type { Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboOption = { value: string; label: string; tone?: Tone; hint?: string };

/**
 * The hub's dropdown: type to search, pick with the mouse or arrow keys and
 * Enter, and, where the person may, "+ Create" a new option from what they
 * typed without leaving the page.
 */
export function Combobox({
  options,
  value,
  onChange,
  onCreate,
  createNoun = "option",
  placeholder = "Choose…",
  searchPlaceholder,
  allowClear = true,
  pills = false,
  disabled,
  id,
  className,
  trigger,
  open: openProp,
  onOpenChange,
  align = "start",
  "aria-label": ariaLabel,
}: {
  options: ComboOption[];
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  /** Make a new option from the typed text; resolves to it, or null if it failed. */
  onCreate?: (label: string) => Promise<ComboOption | null>;
  /** "client", "status"…: shown as "+ Create client “Acme”". */
  createNoun?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  allowClear?: boolean;
  /** Show options as status pills (for option sets with tones). */
  pills?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** A custom trigger (e.g. a table cell); defaults to a field-style button. */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "center" | "end";
  "aria-label"?: string;
}) {
  const [openState, setOpenState] = React.useState(false);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
    if (!next) setQuery("");
  };
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [added, setAdded] = React.useState<ComboOption[]>([]);
  const all = React.useMemo(() => {
    const known = new Set(options.map((option) => option.value));
    return [...options, ...added.filter((option) => !known.has(option.value))];
  }, [options, added]);
  const selected = all.find((option) => option.value === value) ?? null;
  const typed = query.trim();
  const exact = all.some((option) => option.label.toLowerCase() === typed.toLowerCase());

  const pick = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  const create = async () => {
    if (!onCreate || !typed || creating) return;
    setCreating(true);
    try {
      const made = await onCreate(typed);
      if (made) {
        setAdded((current) => [...current, made]);
        pick(made.value);
      }
    } finally {
      setCreating(false);
    }
  };

  const label = (option: ComboOption) => (pills && option.tone ? <TonePill tone={option.tone}>{option.label}</TonePill> : <span className="truncate">{option.label}</span>);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <button
            type="button"
            id={id}
            aria-label={ariaLabel}
            className={cn(
              "flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-50 dark:bg-input/20",
              className,
            )}
          >
            {selected ? label(selected) : <span className="truncate text-muted-foreground">{placeholder}</span>}
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align={align} className="w-[min(18rem,90vw)]" onClick={(event) => event.stopPropagation()}>
        <CommandPrimitive
          className="flex flex-col"
          filter={(itemValue, search) => (itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}
          onKeyDown={(event) => {
            // Enter with nothing matching creates the typed option.
            if (event.key === "Enter" && onCreate && typed && !exact && !all.some((option) => option.label.toLowerCase().includes(typed.toLowerCase()))) {
              event.preventDefault();
              void create();
            }
          }}
        >
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <CommandPrimitive.Input
              value={query}
              onValueChange={setQuery}
              placeholder={searchPlaceholder ?? (onCreate ? `Search or add a ${createNoun}` : "Search")}
              className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              autoFocus
            />
          </div>
          <CommandPrimitive.List className="max-h-64 overflow-y-auto p-1">
            <CommandPrimitive.Empty className="px-2 py-3 text-center text-xs text-muted-foreground">{onCreate ? "No match yet." : "No match."}</CommandPrimitive.Empty>
            {all.map((option) => (
              <CommandPrimitive.Item
                key={option.value}
                value={`${option.label} ${option.hint ?? ""} ${option.value}`}
                onSelect={() => pick(option.value)}
                className="flex cursor-default select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[selected=true]:bg-accent"
              >
                <Check className={cn("size-3.5 shrink-0", option.value === value ? "opacity-100" : "opacity-0")} aria-hidden />
                {label(option)}
                {option.hint && <span className="ml-auto truncate text-xs text-muted-foreground">{option.hint}</span>}
              </CommandPrimitive.Item>
            ))}
            {allowClear && value && !typed && (
              <CommandPrimitive.Item value="__clear" onSelect={() => pick(null)} className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground outline-none data-[selected=true]:bg-accent">
                <X className="size-3.5" aria-hidden /> Clear
              </CommandPrimitive.Item>
            )}
            {onCreate && typed && !exact && (
              <CommandPrimitive.Item
                value={`__create ${typed}`}
                onSelect={() => void create()}
                forceMount
                className="mt-1 flex cursor-default items-center gap-2 rounded-md border-t px-2 py-1.5 text-sm font-medium outline-none data-[selected=true]:bg-accent"
                data-testid="combobox-create"
              >
                {creating ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
                Add {createNoun} “{typed}”
              </CommandPrimitive.Item>
            )}
          </CommandPrimitive.List>
        </CommandPrimitive>
      </PopoverContent>
    </Popover>
  );
}
