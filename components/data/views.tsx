"use client";

import { useState } from "react";
import { addDays, addMonths, endOfMonth, format, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { optionsFor, optionTone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Cell, displayText } from "./format";
import { FieldInput } from "./field-input";
import { TONE_BAR, TonePill } from "./pill";
import { Gantt, type GanttItem } from "./gantt";
import { spanOf, type Span } from "@/lib/gantt";
import type { FieldDef } from "./types";

type Row = Record<string, unknown>;

/* ------------------------------------------------------------------ */
/* Grid                                                                */
/* ------------------------------------------------------------------ */

export function groupRows(rows: Row[], field: FieldDef | null): { key: string; label: string; rows: Row[] }[] {
  if (!field) return [{ key: "all", label: "", rows }];
  const map = new Map<string, Row[]>();
  for (const row of rows) {
    const values = field.type === "tags" ? ((row[field.key] as string[]) ?? []) : [row[field.key]];
    for (const value of values.length ? values : [null]) {
      const key = value === null || value === undefined || value === "" ? "__none" : String(value);
      map.set(key, [...(map.get(key) ?? []), row]);
    }
  }
  // Option lists keep their own order; anything else (a project, a person)
  // follows the rows, so the group with the closest date comes first.
  const order = field.options ? optionsFor(field.options).map((option) => option.value) : [...map.keys()];
  const keys = [...order.filter((key) => map.has(key)), ...[...map.keys()].filter((key) => !order.includes(key))];
  return keys.map((key) => ({
    key,
    label: key === "__none" ? `No ${field.label.toLowerCase()}` : displayText(field, field.type === "tags" ? key : key) || key,
    rows: map.get(key)!,
  }));
}

/* ------------------------------------------------------------------ */
/* Kanban                                                              */
/* ------------------------------------------------------------------ */

export function KanbanView({
  rows,
  fields,
  field,
  titleField,
  titleOf,
  canEdit,
  onMove,
  onOpen,
  onAdd,
  noun = "card",
}: {
  rows: Row[];
  fields: FieldDef[];
  field: FieldDef;
  titleField: string;
  /** Display text for a card or bar title (labels for options and links, DD/MM/YYYY for dates). */
  titleOf?: (row: Row) => string;
  canEdit: boolean;
  onMove: (row: Row, value: string) => void;
  onOpen: (row: Row) => void;
  /** Quick add at the foot of each column, in that column. */
  onAdd?: (values: Row) => Promise<boolean>;
  noun?: string;
}) {
  const [over, setOver] = useState<string | null>(null);
  const columns = field.options
    ? optionsFor(field.options).map((option) => ({ value: option.value, label: option.label }))
    : Object.entries(field.refLabels ?? {}).map(([value, label]) => ({ value, label }));
  const meta = fields.filter((candidate) => !candidate.hidden && candidate.key !== titleField && candidate.key !== field.key).slice(0, 3);

  return (
    <div className="flex gap-3 overflow-x-auto pb-2" data-testid="kanban-view">
      {columns.map((column) => {
        const items = rows.filter((row) => String(row[field.key] ?? "") === column.value);
        const tone = field.options ? optionTone(field.options, column.value) : "neutral";
        return (
          <div
            key={column.value}
            className={cn("flex w-72 shrink-0 flex-col rounded-lg border bg-muted/30 transition-colors", over === column.value && "border-ring bg-accent/60")}
            onDragOver={(event) => {
              if (!canEdit) return;
              event.preventDefault();
              setOver(column.value);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(null);
              const id = event.dataTransfer.getData("text/plain");
              const row = rows.find((candidate) => String(candidate.id) === id);
              if (row && String(row[field.key]) !== column.value) onMove(row, column.value);
            }}
          >
            <div className="flex items-center justify-between gap-2 px-3 py-2.5">
              <span className="flex items-center gap-2 text-xs font-semibold">
                <span className={cn("size-2 rounded-full", TONE_BAR[tone])} aria-hidden />
                {column.label}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">{items.length}</span>
            </div>
            <div className="flex min-h-16 flex-col gap-2 px-2 pb-2">
              {items.map((row) => (
                <button
                  type="button"
                  key={String(row.id)}
                  draggable={canEdit}
                  onDragStart={(event) => event.dataTransfer.setData("text/plain", String(row.id))}
                  onClick={() => onOpen(row)}
                  className="flex flex-col gap-1.5 rounded-md border bg-card p-3 text-left text-sm shadow-xs transition-shadow hover:shadow-md"
                  data-testid="kanban-card"
                >
                  <span className="font-medium leading-snug">{(titleOf ? titleOf(row) : String(row[titleField] ?? ""))}</span>
                  {meta.map((metaField) => (
                    <span key={metaField.key} className="text-xs text-muted-foreground">
                      <Cell field={metaField} value={row[metaField.key]} />
                    </span>
                  ))}
                </button>
              ))}
              {canEdit && onAdd && <KanbanAdd noun={noun} onAdd={(title) => onAdd({ [field.key]: column.value, [titleField]: title })} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function KanbanAdd({ noun, onAdd }: { noun: string; onAdd: (title: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
        <Plus className="size-3.5" aria-hidden /> Add {noun}
      </button>
    );
  }
  return (
    <input
      autoFocus
      value={text}
      disabled={busy}
      aria-label={`Add ${noun}`}
      placeholder={`Name, then Enter`}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => !text.trim() && setOpen(false)}
      onKeyDown={async (event) => {
        if (event.key === "Escape") {
          setText("");
          setOpen(false);
        }
        if (event.key === "Enter" && text.trim()) {
          setBusy(true);
          const ok = await onAdd(text.trim());
          setBusy(false);
          if (ok) setText("");
        }
      }}
      className="rounded-md border bg-card px-2.5 py-2 text-sm outline-none focus:border-ring"
    />
  );
}

/* ------------------------------------------------------------------ */
/* Calendar                                                            */
/* ------------------------------------------------------------------ */

export function CalendarView({
  rows,
  dateField,
  titleField,
  titleOf,
  toneField,
  onOpen,
}: {
  rows: Row[];
  dateField: FieldDef;
  titleField: string;
  /** Display text for a card or bar title (labels for options and links, DD/MM/YYYY for dates). */
  titleOf?: (row: Row) => string;
  toneField?: FieldDef;
  onOpen: (row: Row) => void;
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const end = endOfMonth(month);
  const days: Date[] = [];
  for (let d = start; d <= end || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d);
  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <div className="rounded-lg border bg-card" data-testid="calendar-view">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <span className="text-sm font-semibold">{format(month, "MMMM yyyy")}</span>
        <div className="flex gap-1">
          <Button size="icon-sm" variant="ghost" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMonth(startOfMonth(new Date()))}>
            Today
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
          <div key={name} className="py-2">
            {name}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((date) => {
          const key = format(date, "yyyy-MM-dd");
          const items = rows.filter((row) => String(row[dateField.key] ?? "").slice(0, 10) === key);
          const inMonth = date.getMonth() === month.getMonth();
          return (
            <div key={key} className={cn("min-h-24 border-b border-r p-1.5 text-xs [&:nth-child(7n)]:border-r-0", !inMonth && "bg-muted/30 text-muted-foreground")}>
              <span className={cn("mb-1 inline-flex size-5 items-center justify-center rounded-full tabular-nums", key === today && "bg-highlight text-background font-semibold")}>
                {format(date, "d")}
              </span>
              <div className="flex flex-col gap-1">
                {items.map((row) => {
                  const tone = toneField?.options ? optionTone(toneField.options, String(row[toneField.key] ?? "")) : "neutral";
                  return (
                    <button
                      key={String(row.id)}
                      type="button"
                      onClick={() => onOpen(row)}
                      className="flex items-center gap-1 truncate rounded bg-secondary px-1.5 py-1 text-left text-[11px] font-medium text-secondary-foreground hover:bg-accent"
                    >
                      <span className={cn("size-1.5 shrink-0 rounded-full", TONE_BAR[tone])} aria-hidden />
                      <span className="truncate">{(titleOf ? titleOf(row) : String(row[titleField] ?? ""))}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Gantt / timeline                                                    */
/* ------------------------------------------------------------------ */

export function GanttView({
  rows,
  startField,
  endField,
  titleField,
  titleOf,
  toneField,
  groupField,
  subField,
  milestones = false,
  canEdit = false,
  onOpen,
  onDates,
}: {
  rows: Row[];
  startField: FieldDef;
  endField: FieldDef;
  titleField: string;
  /** Display text for a card or bar title (labels for options and links, DD/MM/YYYY for dates). */
  titleOf?: (row: Row) => string;
  toneField?: FieldDef;
  /** Group the bars under this field (phase, project, person…). */
  groupField?: FieldDef | null;
  /** Shown under each title in the left column. */
  subField?: FieldDef;
  /** Single dates are deadlines: show them as diamonds. */
  milestones?: boolean;
  canEdit?: boolean;
  onOpen: (row: Row) => void;
  /** Save new dates after a drag: only the fields given. */
  onDates?: (row: Row, patch: Record<string, string>) => void;
}) {
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  const single = startField.key === endField.key;
  const editable = Boolean(canEdit && onDates && startField.editable !== false && endField.editable !== false);
  const grouped = groupField ? groupRows(rows, groupField) : null;
  const groupOf = new Map<string, string>();
  for (const group of grouped ?? []) for (const row of group.rows) if (!groupOf.has(String(row.id))) groupOf.set(String(row.id), group.key);

  const items: GanttItem[] = [];
  let undated = 0;
  for (const row of rows) {
    const span = spanOf(row[startField.key], row[endField.key]);
    if (!span) {
      undated++;
      continue;
    }
    items.push({
      ...span,
      id: String(row.id),
      label: titleOf ? titleOf(row) : String(row[titleField] ?? ""),
      sub: subField ? displayText(subField, row[subField.key]) || undefined : undefined,
      tone: toneField?.options ? optionTone(toneField.options, String(row[toneField.key] ?? "")) : "neutral",
      group: groupOf.get(String(row.id)),
      milestone: milestones && (single || !row[startField.key]),
      movable: editable,
      resizable: editable && !single,
      detail: toneField ? displayText(toneField, row[toneField.key]) : undefined,
    });
  }
  items.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));

  const change = (id: string, span: Span) => {
    const row = byId.get(id);
    if (!row || !onDates) return;
    if (single) return onDates(row, { [startField.key]: span.start });
    const hadStart = Boolean(row[startField.key]);
    const hadEnd = Boolean(row[endField.key]);
    const ranged = span.start !== span.end;
    const patch: Record<string, string> = {};
    if (hadStart || ranged) patch[startField.key] = span.start;
    if (hadEnd || ranged) patch[endField.key] = span.end;
    onDates(row, patch);
  };

  return (
    <Gantt
      items={items}
      groups={grouped?.map((group) => ({ key: group.key, label: group.label }))}
      heading={single ? startField.label : `${startField.label} → ${endField.label}`}
      undated={undated}
      onOpen={(id) => {
        const row = byId.get(id);
        if (row) onOpen(row);
      }}
      onChange={editable ? change : undefined}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Gallery                                                             */
/* ------------------------------------------------------------------ */

const HUES = [32, 152, 210, 265, 12, 180, 90, 330];

export function GalleryView({
  rows,
  fields,
  titleField,
  titleOf,
  galleryFields,
  toneField,
  onOpen,
}: {
  rows: Row[];
  fields: FieldDef[];
  titleField: string;
  /** Display text for a card or bar title (labels for options and links, DD/MM/YYYY for dates). */
  titleOf?: (row: Row) => string;
  galleryFields?: string[];
  toneField?: FieldDef;
  onOpen: (row: Row) => void;
}) {
  const shown = (galleryFields ?? fields.filter((field) => !field.hidden && field.key !== titleField).slice(0, 3).map((field) => field.key))
    .map((key) => fields.find((field) => field.key === key))
    .filter(Boolean) as FieldDef[];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-testid="gallery-view">
      {rows.map((row, index) => {
        const title = (titleOf ? titleOf(row) : String(row[titleField] ?? ""));
        const hue = HUES[(title.charCodeAt(0) + index) % HUES.length];
        return (
          <button
            type="button"
            key={String(row.id)}
            onClick={() => onOpen(row)}
            className="group flex flex-col overflow-hidden rounded-lg border bg-card text-left shadow-xs transition-shadow hover:shadow-md"
          >
            <div
              className="flex h-24 items-end p-3"
              style={{ background: `linear-gradient(135deg, oklch(0.42 0.05 ${hue}), oklch(0.26 0.03 ${hue + 40}))` }}
              aria-hidden
            >
              {toneField?.options && row[toneField.key] ? (
                <TonePill tone={optionTone(toneField.options, String(row[toneField.key]))} className="bg-background/90">
                  {displayText(toneField, row[toneField.key])}
                </TonePill>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5 p-3">
              <span className="font-medium leading-snug group-hover:underline">{title}</span>
              {shown.map((field) => (
                <span key={field.key} className="text-xs text-muted-foreground">
                  <Cell field={field} value={row[field.key]} />
                </span>
              ))}
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form                                                                */
/* ------------------------------------------------------------------ */

export function FormView({
  fields,
  defaults,
  onSubmit,
  pending,
  submitLabel,
  titleKey,
}: {
  fields: FieldDef[];
  titleKey?: string;
  defaults: Record<string, unknown>;
  onSubmit: (values: Record<string, unknown>) => Promise<boolean>;
  pending: boolean;
  submitLabel: string;
}) {
  const inForm = fields.filter((field) => field.inForm);
  const [values, setValues] = useState<Record<string, unknown>>(() => ({ ...defaults }));
  return (
    <form
      className="mx-auto flex max-w-xl flex-col gap-4 rounded-lg border bg-card p-6"
      data-testid="form-view"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await onSubmit(values)) setValues({ ...defaults });
      }}
    >
      {inForm.map((field) => (
        <Field key={field.key} label={field.required ? `${field.label} *` : field.label} htmlFor={`form-${field.key}`}>
          <FieldInput
            id={`form-${field.key}`}
            field={field}
            value={values[field.key] ?? null}
            onChange={(value) => setValues((prev) => ({ ...prev, [field.key]: value }))}
            onPatch={({ __placeName, ...patch }) =>
              // A picked place fills its coordinates, and the name too while that is still empty.
              setValues((prev) => ({ ...prev, ...patch, ...(titleKey && !prev[titleKey] && __placeName && titleKey !== field.key ? { [titleKey]: __placeName } : {}) }))
            }
          />
        </Field>
      ))}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
