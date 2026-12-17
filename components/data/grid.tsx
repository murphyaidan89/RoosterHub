"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Circle, CircleCheck, CornerDownRight, PanelRightOpen, Plus, Trash2 } from "lucide-react";

import { Combobox } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";
import { optionsFor, optionTone, type Tone } from "@/lib/labels";
import { fieldOptions, useCreateFor } from "./field-input";
import { TONE_BAR, TONE_GROUP } from "./pill";
import { Cell } from "./format";
import { InlineCell } from "./inline-cell";
import type { FieldDef } from "./types";
import { groupRows } from "./views";

type Row = Record<string, unknown>;

export type QuickAdd = {
  /** "task": the add row reads "Add task". */
  noun: string;
  /** Creates a row from these values; resolves true when it worked. */
  onAdd: (values: Row) => Promise<boolean>;
  /** Required linked fields the defaults don't fill (e.g. Project on All tasks). */
  missing: FieldDef[];
};

/**
 * The grid, editable in place like Asana or Wrike: click any value to change
 * it, tick tasks off, add a row (or a subtask) by typing its name and
 * pressing Enter, select rows to change or delete several at once.
 */
export function GridView({
  rows,
  allRows,
  fields,
  titleField,
  groupBy,
  sort,
  onSort,
  onOpen,
  titleHref,
  compact,
  canEdit,
  canDelete,
  onPatch,
  onDelete,
  onError,
  parentField,
  completeToggle,
  quickAdd,
  selected,
  onSelect,
  summaryKey,
}: {
  rows: Row[];
  allRows: Row[];
  fields: FieldDef[];
  titleField: string;
  groupBy: FieldDef | null;
  sort: { key: string; dir: "asc" | "desc" } | null;
  onSort: (key: string) => void;
  onOpen: (row: Row) => void;
  /**
   * Records with their own page (projects, crew, shoot days, estimates): the
   * title is a link to that page, not a click-to-edit cell. Rename it there.
   */
  titleHref?: string;
  compact?: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onPatch: (row: Row, key: string, value: unknown, also?: Record<string, unknown>) => void;
  onDelete: (ids: string[]) => void;
  onError: (message: string) => void;
  parentField?: string;
  completeToggle?: { key: string; done: string; open: string };
  quickAdd?: QuickAdd;
  selected: Set<string>;
  onSelect: (ids: string[], on: boolean) => void;
  /** A status-style field summarised as a colour bar at the foot of each group. */
  summaryKey?: string;
}) {
  const visible = fields.filter((field) => !field.hidden);
  const groups = useMemo(() => groupRows(rows, groupBy), [rows, groupBy]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [addingUnder, setAddingUnder] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [foldedGroups, setFoldedGroups] = useState<Set<string>>(new Set());
  const summaryField = summaryKey ? fields.find((field) => field.key === summaryKey && field.type === "select" && field.options) : undefined;
  const selectable = canEdit;
  const columns = visible.length + (selectable ? 1 : 0) + (canEdit ? 1 : 0);

  // Subtask counts come from every row, so a filter doesn't hide them.
  const childrenAll = useMemo(() => {
    const map = new Map<string, Row[]>();
    if (!parentField) return map;
    for (const row of allRows) {
      const parent = row[parentField];
      if (typeof parent === "string" && parent) map.set(parent, [...(map.get(parent) ?? []), row]);
    }
    return map;
  }, [allRows, parentField]);

  const allIds = rows.map((row) => String(row.id));
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.has(id));

  const renderTree = (groupRowsList: Row[], groupValues: Row, bar: string) => {
    const ids = new Set(groupRowsList.map((row) => String(row.id)));
    const children = new Map<string, Row[]>();
    const tops: Row[] = [];
    for (const row of groupRowsList) {
      const parent = parentField ? row[parentField] : null;
      if (typeof parent === "string" && ids.has(parent)) children.set(parent, [...(children.get(parent) ?? []), row]);
      else tops.push(row);
    }
    const out: React.ReactNode[] = [];
    const walk = (row: Row, depth: number) => {
      const id = String(row.id);
      const kids = children.get(id) ?? [];
      out.push(renderRow(row, depth, kids.length > 0, bar));
      if (!collapsed.has(id)) {
        for (const kid of kids) walk(kid, depth + 1);
        if (addingUnder === id && quickAdd) {
          out.push(
            <QuickAddRow
              key={`sub-${id}`}
              columns={columns}
              depth={depth + 1}
              noun={`subtask`}
              titleField={titleField}
              missing={[]}
              autoFocus
              onCancel={() => setAddingUnder(null)}
              onAdd={(values) =>
                quickAdd.onAdd({
                  ...values,
                  ...(parentField ? { [parentField]: id } : {}),
                  ...("projectId" in row ? { projectId: row.projectId } : {}),
                  ...("phase" in row ? { phase: row.phase } : {}),
                })
              }
              onError={onError}
              leadingCells={selectable ? 1 : 0}
              bar={bar}
            />,
          );
        }
      }
    };
    for (const row of tops) walk(row, 0);
    if (quickAdd) {
      out.push(
        <QuickAddRow
          key="add"
          columns={columns}
          depth={0}
          noun={quickAdd.noun}
          titleField={titleField}
          missing={quickAdd.missing.filter((field) => !(field.key in groupValues))}
          onAdd={(values) => quickAdd.onAdd({ ...groupValues, ...values })}
          onError={onError}
          leadingCells={selectable ? 1 : 0}
          bar={bar}
        />,
      );
    }
    return out;
  };

  const renderRow = (row: Row, depth: number, hasKids: boolean, bar: string) => {
    const id = String(row.id);
    const done = completeToggle ? row[completeToggle.key] === completeToggle.done : false;
    const kids = childrenAll.get(id) ?? [];
    const kidsDone = completeToggle ? kids.filter((kid) => kid[completeToggle.key] === completeToggle.done).length : 0;
    return (
      <tr
        key={id}
        className={cn("group/row border-b last:border-b-0 hover:bg-accent/40", !canEdit && "cursor-pointer", selected.has(id) && "bg-highlight-soft/40")}
        onClick={canEdit ? undefined : () => onOpen(row)}
        data-testid="grid-row"
        data-row-id={id}
        data-depth={depth}
      >
        {selectable && (
          <td className={cn("w-8 border-l-4 pl-2 align-middle", bar)}>
            <input
              type="checkbox"
              aria-label="Select row"
              className={cn("size-3.5 accent-[var(--foreground)] opacity-0 transition-opacity group-hover/row:opacity-100 focus:opacity-100", selected.has(id) && "opacity-100")}
              checked={selected.has(id)}
              onChange={(event) => onSelect([id], event.target.checked)}
            />
          </td>
        )}
        {visible.map((field) => {
          const isTitle = field.key === titleField;
          return (
            <td
              key={field.key}
              className={cn(
                "overflow-hidden border-r border-border/60 align-middle last:border-r-0",
                isBlock(field) ? "h-9 w-36 p-0" : cn("px-3", compact ? "py-1" : "py-1.5"),
                !isTitle && field.type !== "longtext" && "whitespace-nowrap",
                isTitle && "min-w-64",
                isTitle && !selectable && cn("border-l-4", bar),
              )}
            >
              {isTitle ? (
                <div className="flex min-w-0 items-center gap-1" style={{ paddingLeft: `${depth * 1.4}rem` }}>
                  {parentField && (
                    <button
                      type="button"
                      className={cn("grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-accent", !hasKids && "invisible")}
                      aria-label={collapsed.has(id) ? "Show subtasks" : "Hide subtasks"}
                      onClick={(event) => {
                        event.stopPropagation();
                        setCollapsed((current) => {
                          const next = new Set(current);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        });
                      }}
                    >
                      {collapsed.has(id) ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                    </button>
                  )}
                  {completeToggle && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      aria-label={done ? "Mark as not done" : "Mark as done"}
                      data-testid="complete-toggle"
                      className={cn("grid size-5 shrink-0 place-items-center rounded-full", done ? "text-success" : "text-muted-foreground hover:text-success")}
                      onClick={(event) => {
                        event.stopPropagation();
                        onPatch(row, completeToggle.key, done ? completeToggle.open : completeToggle.done);
                      }}
                    >
                      {done ? <CircleCheck className="size-4" /> : <Circle className="size-4" />}
                    </button>
                  )}
                  {titleHref ? (
                    <Link
                      href={titleHref.replace("{id}", encodeURIComponent(id))}
                      onClick={(event) => event.stopPropagation()}
                      data-testid="open-row-link"
                      className={cn("block min-w-0 flex-1 truncate rounded-md px-1.5 -mx-1.5 py-0.5 font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40", done && "text-muted-foreground line-through")}
                    >
                      <Cell field={{ ...field, refHref: undefined }} value={row[field.key]} />
                    </Link>
                  ) : (
                    <InlineCell
                      field={field}
                      value={row[field.key]}
                      canEdit={canEdit}
                      onSave={(value, also) => onPatch(row, field.key, value, also)}
                      onError={onError}
                      emphasis
                      className={cn("flex-1", done && "text-muted-foreground line-through")}
                    />
                  )}
                  {kids.length > 0 && (
                    <span className="shrink-0 rounded bg-secondary px-1.5 text-[10px] tabular-nums text-muted-foreground" title="Subtasks done">
                      {kidsDone}/{kids.length}
                    </span>
                  )}
                  {canEdit && parentField && quickAdd && (
                    <button
                      type="button"
                      className="grid size-6 shrink-0 place-items-center rounded text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus:opacity-100 group-hover/row:opacity-100"
                      aria-label="Add a subtask"
                      title="Add a subtask"
                      onClick={(event) => {
                        event.stopPropagation();
                        setCollapsed((current) => {
                          const next = new Set(current);
                          next.delete(id);
                          return next;
                        });
                        setAddingUnder(id);
                      }}
                    >
                      <CornerDownRight className="size-3.5" />
                    </button>
                  )}
                  {canEdit && !titleHref && (
                    <button
                      type="button"
                      className="grid size-6 shrink-0 place-items-center rounded text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus:opacity-100 group-hover/row:opacity-100"
                      aria-label="Open details"
                      title="Open details"
                      data-testid="open-row"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(row);
                      }}
                    >
                      <PanelRightOpen className="size-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <InlineCell
                  field={field}
                  value={row[field.key]}
                  canEdit={canEdit}
                  onSave={(value, also) => onPatch(row, field.key, value, also)}
                  onError={onError}
                  placeholder="—"
                  block={isBlock(field)}
                />
              )}
            </td>
          );
        })}
        {canEdit && (
          <td className="w-16 pr-2 text-right align-middle">
            {canDelete &&
              (confirming === id ? (
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs">
                  <button
                    type="button"
                    className="rounded bg-destructive px-1.5 py-0.5 font-medium text-white"
                    onClick={() => {
                      setConfirming(null);
                      onDelete([id]);
                    }}
                    data-testid="confirm-delete"
                  >
                    {kids.length ? `Delete + ${kids.length} sub` : "Delete"}
                  </button>
                  <button type="button" className="rounded px-1 py-0.5 text-muted-foreground hover:text-foreground" onClick={() => setConfirming(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="grid size-6 place-items-center rounded text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus:opacity-100 group-hover/row:opacity-100"
                  aria-label="Delete"
                  title="Delete"
                  data-testid="delete-row"
                  onClick={() => setConfirming(id)}
                >
                  <Trash2 className="size-3.5" />
                </button>
              ))}
          </td>
        )}
      </tr>
    );
  };

  const headerRow = (key: string) => (
    <tr key={`head-${key}`} className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
      {selectable && (
        <th className="w-9 pl-3">
          <input
            type="checkbox"
            aria-label="Select all"
            className="size-3.5 accent-[var(--foreground)]"
            checked={allSelected}
            onChange={(event) => onSelect(allIds, event.target.checked)}
          />
        </th>
      )}
      {visible.map((field) => (
        <th
          key={field.key}
          className={cn("whitespace-nowrap border-r border-border/60 px-3 font-medium last:border-r-0", compact ? "py-1.5" : "py-2", isBlock(field) && "text-center")}
          style={{ width: columnWidth(field, titleField) }}
        >
          <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => onSort(field.key)}>
            {field.label}
            {sort?.key === field.key && (sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
          </button>
        </th>
      ))}
      {canEdit && <th className="w-20" aria-label="Actions" />}
    </tr>
  );

  return (
    <div className="flex flex-col gap-6" data-testid="grid-view">
      {groups.map((group, index) => {
        const groupValues: Row = groupBy && group.key !== "__none" && groupBy.type !== "tags" ? { [groupBy.key]: group.key } : {};
        const tone = groupTone(groupBy, group.key, index);
        const colours = TONE_GROUP[tone];
        const folded = foldedGroups.has(group.key);
        return (
          <section key={group.key} className="flex flex-col gap-1.5" data-testid="grid-group">
            {groupBy && (
              <button
                type="button"
                className={cn("flex w-fit items-center gap-1.5 text-sm font-semibold", colours.text)}
                aria-expanded={!folded}
                onClick={() =>
                  setFoldedGroups((current) => {
                    const next = new Set(current);
                    if (next.has(group.key)) next.delete(group.key);
                    else next.add(group.key);
                    return next;
                  })
                }
              >
                {folded ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
                {group.label}
                <span className="text-xs font-normal text-muted-foreground">
                  {group.rows.length} {group.rows.length === 1 ? (quickAdd?.noun ?? "item") : `${quickAdd?.noun ?? "item"}s`}
                </span>
              </button>
            )}
            {folded ? (
              <div className={cn("flex items-center justify-between gap-3 rounded-md border border-l-4 bg-card px-3 py-2 text-xs text-muted-foreground", colours.border)}>
                <span>{group.rows.length} hidden</span>
                {summaryField && <SummaryBar field={summaryField} rows={group.rows} />}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border bg-card">
                <table className="w-full min-w-max table-fixed border-collapse text-sm">
                  <thead>{headerRow(group.key)}</thead>
                  <tbody>
                    <Fragment>{renderTree(group.rows, groupValues, colours.border)}</Fragment>
                  </tbody>
                  {summaryField && group.rows.length > 0 && (
                    <tfoot>
                      <tr className="border-t">
                        {selectable && <td />}
                        {visible.map((field) => (
                          <td key={field.key} className="px-1 py-1.5">
                            {field.key === summaryField.key && <SummaryBar field={summaryField} rows={group.rows} />}
                          </td>
                        ))}
                        {canEdit && <td />}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Fixed column widths, so every group's table lines up like one board. */
function columnWidth(field: FieldDef, titleField: string): string | undefined {
  if (field.width) return field.width;
  if (field.key === titleField) return "20rem";
  if (field.person) return "11rem";
  if (field.type === "date") return "8.5rem";
  if (field.type === "select") return "9.5rem";
  if (field.type === "ref") return "12rem";
  if (field.type === "number" || field.type === "bool") return "6rem";
  return "11rem";
}

/** Status-style select fields fill their whole cell with colour, as in Monday.com. */
function isBlock(field: FieldDef): boolean {
  return field.type === "select" && Boolean(field.options) && optionsFor(field.options!).some((option) => option.tone && option.tone !== "neutral");
}

const GROUP_CYCLE: Tone[] = ["info", "accent", "good", "bad", "warn", "neutral"];

/** A group's colour: its option's own colour, or the next in a fixed cycle. */
function groupTone(field: FieldDef | null, key: string, index: number): Tone {
  if (!field) return "info";
  if (field.options && key !== "__none") {
    const tone = optionTone(field.options, key);
    if (tone !== "neutral" && tone !== "muted") return tone;
  }
  return GROUP_CYCLE[index % GROUP_CYCLE.length];
}

/** The colour bar at the foot of a group: how many rows are at each status. */
function SummaryBar({ field, rows }: { field: FieldDef; rows: Row[] }) {
  const options = optionsFor(field.options!);
  const total = rows.length;
  if (!total) return null;
  const counts = options.map((option) => ({ ...option, count: rows.filter((row) => row[field.key] === option.value).length })).filter((option) => option.count > 0);
  const title = counts.map((option) => `${option.label}: ${option.count}`).join(", ");
  return (
    <div className="flex h-5 min-w-28 overflow-hidden rounded-sm" title={title} aria-label={`${field.label}: ${title}`} role="img" data-testid="status-summary">
      {counts.map((option) => (
        <span key={option.value} className={TONE_BAR[option.tone ?? "neutral"]} style={{ width: `${(option.count / total) * 100}%` }} />
      ))}
    </div>
  );
}

/** "+ Add task": type a name, press Enter, keep typing the next one. */
export function QuickAddRow({
  columns,
  depth,
  noun,
  titleField,
  missing,
  onAdd,
  onError,
  onCancel,
  autoFocus,
  leadingCells,
  bar,
}: {
  columns: number;
  depth: number;
  noun: string;
  titleField: string;
  missing: FieldDef[];
  onAdd: (values: Row) => Promise<boolean>;
  onError: (message: string) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  leadingCells: number;
  /** The group's colour bar down the left edge. */
  bar?: string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [refs, setRefs] = useState<Row>({});
  const input = useRef<HTMLInputElement>(null);

  const submit = async () => {
    const title = text.trim();
    if (!title || busy) return;
    const gap = missing.find((field) => !refs[field.key]);
    if (gap) {
      onError(`Choose a ${gap.label.toLowerCase()} for the new ${noun} first.`);
      return;
    }
    setBusy(true);
    const ok = await onAdd({ ...refs, [titleField]: title });
    setBusy(false);
    if (ok) {
      setText("");
      input.current?.focus();
    }
  };

  return (
    <tr className="border-b last:border-b-0" data-testid="quick-add-row">
      {leadingCells > 0 && <td className={cn("border-l-4 opacity-50", bar)} />}
      <td colSpan={columns - leadingCells} className={cn("px-3 py-1", leadingCells === 0 && cn("border-l-4", bar))}>
        <div className="flex flex-wrap items-center gap-2" style={{ paddingLeft: `${depth * 1.4 + (depth ? 1.5 : 0)}rem` }}>
          <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={input}
            value={text}
            autoFocus={autoFocus}
            disabled={busy}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit();
              if (event.key === "Escape") {
                setText("");
                onCancel?.();
              }
            }}
            onBlur={() => {
              if (!text.trim()) onCancel?.();
            }}
            placeholder={`Add ${noun}`}
            aria-label={`Add ${noun}`}
            className="h-7 min-w-48 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
          />
          {text.trim() &&
            missing.map((field) => (
              <MissingPicker key={field.key} field={field} value={refs[field.key]} onChange={(value) => setRefs((current) => ({ ...current, [field.key]: value }))} onError={onError} />
            ))}
        </div>
      </td>
    </tr>
  );
}

function MissingPicker({ field, value, onChange, onError }: { field: FieldDef; value: unknown; onChange: (value: unknown) => void; onError: (message: string) => void }) {
  const { onCreate, noun } = useCreateFor(field, onError);
  return (
    <Combobox
      aria-label={field.label}
      options={fieldOptions(field)}
      value={value ? String(value) : null}
      onChange={onChange}
      onCreate={onCreate}
      createNoun={noun}
      allowClear={false}
      placeholder={`${field.label}…`}
      className="h-7 w-48 text-xs"
    />
  );
}
