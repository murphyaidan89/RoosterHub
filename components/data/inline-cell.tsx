"use client";

import { useRef, useState } from "react";

import { ArrowUpRight } from "lucide-react";

import { Combobox } from "@/components/ui/combobox";
import { optionLabel, optionTone } from "@/lib/labels";
import { cn, safeUrl } from "@/lib/utils";
import { Cell } from "./format";
import { TONE_BLOCK } from "./pill";
import { PlaceSearch } from "@/components/places/place-search";
import { fieldOptions, placePatch, useCreateFor } from "./field-input";
import type { FieldDef } from "./types";

/** Fields that can be changed right in the cell (money opens the drawer). */
export function inlineEditable(field: FieldDef, canEdit: boolean): boolean {
  return canEdit && field.editable !== false && field.type !== "datetime" && field.type !== "money";
}

const shell =
  "flex min-h-7 whitespace-nowrap w-full min-w-0 items-center rounded-md px-1.5 -mx-1.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/40";

/**
 * A value you click to change, like a cell in Asana or Wrike: dropdowns open
 * straight away, text and dates turn into a box that saves on Enter or when
 * you click away (Esc cancels). Saves through `onSave`.
 */
export function InlineCell({
  field,
  value,
  canEdit,
  onSave,
  onError,
  className,
  placeholder,
  emphasis,
  multiline,
  block,
}: {
  field: FieldDef;
  value: unknown;
  canEdit: boolean;
  /** `also`: other fields to save with it (a place's coordinates). */
  onSave: (value: unknown, also?: Record<string, unknown>) => void;
  onError?: (message: string) => void;
  className?: string;
  /** Shown faintly when the value is empty and the cell is editable. */
  placeholder?: string;
  /** Title cells: larger, bolder text. */
  emphasis?: boolean;
  /** Show long text in full (drawer, panels) rather than clipped (grid). */
  multiline?: boolean;
  /** Monday-style: the whole cell is the status colour (select fields only). */
  block?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { onCreate, noun } = useCreateFor(field, onError);
  const editable = inlineEditable(field, canEdit);

  // Links can't sit inside the click-to-edit button, so they get their own icon.
  const linkHref =
    editable && !emptyValue(value)
      ? field.type === "url"
        ? safeUrl(value)
        : field.type === "ref" && field.refHref
          ? field.refHref.replace("{id}", String(value))
          : null
      : null;
  const shownField: FieldDef = editable ? { ...field, refHref: undefined, type: field.type === "url" ? "text" : field.type } : field;
  const empty = value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  const shown =
    empty && editable && placeholder ? (
      <span className="text-muted-foreground/50">{placeholder}</span>
    ) : multiline && field.type === "longtext" && !empty ? (
      <span className="whitespace-pre-wrap break-words">{String(value)}</span>
    ) : (
      <Cell field={shownField} value={value} />
    );
  const withLink = (node: React.ReactNode) =>
    linkHref ? (
      <div className="group/link flex min-w-0 items-center gap-1">
        {node}
        <a
          href={linkHref}
          target={field.type === "url" ? "_blank" : undefined}
          rel={field.type === "url" ? "noreferrer" : undefined}
          onClick={(event) => event.stopPropagation()}
          aria-label={`Open ${field.label.toLowerCase()}`}
          className="grid size-6 shrink-0 place-items-center rounded text-muted-foreground opacity-60 hover:bg-accent hover:text-foreground group-hover/link:opacity-100"
        >
          <ArrowUpRight className="size-3.5" />
        </a>
      </div>
    ) : (
      node
    );

  if (block && field.type === "select" && field.options) {
    const tone = empty ? "muted" : optionTone(field.options, String(value));
    const blockNode = (
      <span
        className={cn(
          "flex h-full min-h-9 w-full items-center justify-center whitespace-nowrap px-2 text-center text-xs font-medium transition-[filter]",
          empty ? "bg-muted/60 text-muted-foreground" : TONE_BLOCK[tone],
          editable && "cursor-pointer hover:brightness-110",
        )}
      >
        {empty ? "" : optionLabel(field.options, String(value))}
      </span>
    );
    if (!editable) return blockNode;
    return (
      <Combobox
        options={fieldOptions(field)}
        value={empty ? null : String(value)}
        onChange={(next) => {
          if (next !== (empty ? null : String(value))) onSave(next);
        }}
        onCreate={onCreate}
        createNoun={noun}
        allowClear={!field.required}
        pills
        align="center"
        trigger={
          <button type="button" className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" aria-label={`Change ${field.label.toLowerCase()}`} onClick={(event) => event.stopPropagation()}>
            {blockNode}
          </button>
        }
      />
    );
  }

  if (!editable) return <div className={cn("min-w-0", emphasis && "font-medium", className)}>{shown}</div>;

  if (field.type === "select" || field.type === "ref") {
    return withLink(
      <Combobox
        options={fieldOptions(field)}
        value={empty ? null : String(value)}
        onChange={(next) => {
          if (next !== (empty ? null : String(value))) onSave(next);
        }}
        onCreate={onCreate}
        createNoun={noun}
        allowClear={!field.required}
        pills={field.type === "select"}
        trigger={
          <button type="button" className={cn(shell, "overflow-hidden", className)} aria-label={`Change ${field.label.toLowerCase()}`} onClick={(event) => event.stopPropagation()}>
            <span className="block min-w-0 truncate">{shown}</span>
          </button>
        }
      />
    );
  }

  if (field.type === "bool") {
    return (
      <input
        type="checkbox"
        aria-label={field.label}
        className="size-4 accent-[var(--foreground)]"
        checked={Boolean(value)}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => onSave(event.target.checked)}
      />
    );
  }

  if (field.type === "place" && editing) {
    return (
      <div className="w-full min-w-64" onClick={(event) => event.stopPropagation()}>
        <PlaceSearch
          value={null}
          autoFocus
          showMap={false}
          ariaLabel={field.label}
          onCancel={() => setEditing(false)}
          onChange={(place) => {
            setEditing(false);
            if (!place) return;
            const { text, also } = placePatch(field, place);
            onSave(text, also);
          }}
        />
      </div>
    );
  }

  if (!editing) {
    return withLink(
      <button
        type="button"
        className={cn(shell, emphasis && "font-medium", className)}
        aria-label={`Edit ${field.label.toLowerCase()}`}
        onClick={(event) => {
          event.stopPropagation();
          setEditing(true);
        }}
      >
        <span className={cn("min-w-0", multiline && field.type === "longtext" ? "py-1" : field.type === "text" || field.type === "longtext" || field.type === "url" || field.type === "place" ? "truncate" : "whitespace-nowrap")}>{shown}</span>
      </button>
    );
  }

  return <InlineEditor field={field} value={value} onDone={() => setEditing(false)} onSave={onSave} className={className} emphasis={emphasis} />;
}

function emptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
}

function toText(field: FieldDef, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (field.type === "tags") return Array.isArray(value) ? value.join(", ") : "";
  return String(value);
}

function fromText(field: FieldDef, text: string): unknown {
  const trimmed = text.trim();
  switch (field.type) {
    case "number":
      return trimmed === "" ? null : Number(trimmed);
    case "date":
      return trimmed || null;
    case "tags":
      return trimmed
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
    case "url":
      return trimmed || null;
    default:
      return field.required ? trimmed : trimmed || (field.type === "text" ? "" : null);
  }
}

function InlineEditor({
  field,
  value,
  onSave,
  onDone,
  className,
  emphasis,
}: {
  field: FieldDef;
  value: unknown;
  onSave: (value: unknown) => void;
  onDone: () => void;
  className?: string;
  emphasis?: boolean;
}) {
  const initial = toText(field, value);
  const [text, setText] = useState(initial);
  const cancelled = useRef(false);
  const cancel = () => {
    cancelled.current = true;
    onDone();
  };
  const commit = () => {
    onDone();
    if (cancelled.current) return;
    if (text === initial) return;
    if (field.required && !text.trim()) return;
    onSave(fromText(field, text));
  };
  const common = {
    autoFocus: true,
    value: text,
    "aria-label": field.label,
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
    onBlur: commit,
    className: cn(
      "w-full min-w-0 rounded-md border border-ring bg-background px-1.5 py-1 text-sm outline-none ring-2 ring-ring/30 -mx-1.5",
      emphasis && "font-medium",
      className,
    ),
  };
  if (field.type === "longtext") {
    return (
      <textarea
        {...common}
        rows={3}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancel();
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) (event.target as HTMLTextAreaElement).blur();
        }}
      />
    );
  }
  return (
    <input
      {...common}
      type={field.type === "date" ? "date" : field.type === "number" ? "number" : field.type === "url" ? "url" : "text"}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape") cancel();
        if (event.key === "Enter") (event.target as HTMLInputElement).blur();
      }}
    />
  );
}
