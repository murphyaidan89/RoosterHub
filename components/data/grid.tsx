"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Circle, CircleCheck, CornerDownRight, PanelRightOpen, Plus, Trash2 } from "lucide-react";

import { Combobox } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";
import { fieldOptions, useCreateFor } from "./field-input";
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
}: {
  rows: Row[];
  allRows: Row[];
  fields: FieldDef[];
  titleField: string;
  groupBy: FieldDef | null;
  sort: { key: string; dir: "asc" | "desc" } | null;
  onSort: (key: string) => void;
  onOpen: (row: Row) => void;
  compact?: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onPatch: (row: Row, key: string, value: unknown) => void;
  onDelete: (ids: string[]) => void;
  onError: (message: string) => void;
  parentField?: string;
  completeToggle?: { key: string; done: string; open: string };
  quickAdd?: QuickAdd;
  selected: Set<string>;
  onSelect: (ids: string[], on: boolean) => void;
}) {
  const visible = fields.filter((field) => !field.hidden);
  const groups = useMemo(() => groupRows(rows, groupBy), [rows, groupBy]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [addingUnder, setAddingUnder] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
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

  const renderTree = (groupRowsList: Row[], groupValues: Row) => {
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
      out.push(renderRow(row, depth, kids.length > 0));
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
        />,
      );
    }
    return out;
  };

  const renderRow = (row: Row, depth: number, hasKids: boolean) => {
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
          <td className="w-8 pl-3 align-middle">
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
            <td key={field.key} className={cn("px-3 align-middle", compact ? "py-1" : "py-1.5", !isTitle && field.type !== "longtext" && "whitespace-nowrap", isTitle && "min-w-64")}>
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
                  <InlineCell
                    field={field}
                    value={row[field.key]}
                    canEdit={canEdit}
                    onSave={(value) => onPatch(row, field.key, value)}
                    onError={onError}
                    emphasis
                    className={cn("flex-1", done && "text-muted-foreground line-through")}
                  />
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
                  {canEdit && (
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
                <InlineCell field={field} value={row[field.key]} canEdit={canEdit} onSave={(value) => onPatch(row, field.key, value)} onError={onError} placeholder="—" />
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

  return (
    <div className="overflow-x-auto rounded-lg border bg-card" data-testid="grid-view">
      <table className="w-full min-w-[40rem] border-collapse text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            {selectable && (
              <th className="w-8 pl-3">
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
              <th key={field.key} className={cn("whitespace-nowrap px-3 font-medium", compact ? "py-2" : "py-2.5")} style={{ width: field.width }}>
                <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => onSort(field.key)}>
                  {field.label}
                  {sort?.key === field.key && (sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                </button>
              </th>
            ))}
            {canEdit && <th className="w-16" aria-label="Actions" />}
          </tr>
        </thead>
        {groups.map((group) => {
          const groupValues: Row = groupBy && group.key !== "__none" && groupBy.type !== "tags" ? { [groupBy.key]: group.key } : {};
          return (
            <tbody key={group.key}>
              {groupBy && (
                <tr className="border-b bg-muted/20">
                  <td colSpan={columns} className="px-3 py-2 text-xs font-semibold">
                    {group.label} <span className="font-normal text-muted-foreground">· {group.rows.length}</span>
                  </td>
                </tr>
              )}
              <Fragment>{renderTree(group.rows, groupValues)}</Fragment>
            </tbody>
          );
        })}
      </table>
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
      {leadingCells > 0 && <td />}
      <td colSpan={columns - leadingCells} className="px-3 py-1">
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
            placeholder={`Add ${noun}: type a name and press Enter`}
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
