"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, CalendarDays, Columns3, GanttChart, LayoutGrid, ListPlus, Plus, Rows3, Search, Trash2, X } from "lucide-react";

import { createRecord, deleteRecords, saveView, updateRecord, updateRecords } from "@/app/actions/records";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { isExtendable } from "@/lib/labels";
import { sortByOrder } from "@/lib/order";
import type { TableName } from "@/lib/db/registry";
import { cn } from "@/lib/utils";
import { displayText, sortValue } from "./format";
import { RecordDrawer } from "./record-drawer";
import type { DataViewProps, FieldDef, ViewConfig, ViewKind } from "./types";
import { Combobox } from "@/components/ui/combobox";
import { fieldOptions } from "./field-input";
import { GridView } from "./grid";
import { CalendarView, FormView, GalleryView, GanttView, KanbanView } from "./views";

/** Linked fields whose dropdown can add a new record by name. */
const REF_TABLES: Record<string, TableName> = { clientId: "clients", locationId: "locations", contactId: "contacts" };

/** Linked fields that hold a person, shown with an avatar. */
const PERSON_KEYS = new Set(["assigneeId", "producerId", "editorId", "ownerId", "internalApprovedBy", "internalSignedOffBy", "userId"]);

const VIEW_META: Record<ViewKind, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  grid: { label: "Main table", icon: Rows3 },
  kanban: { label: "Kanban", icon: Columns3 },
  calendar: { label: "Calendar", icon: CalendarDays },
  gantt: { label: "Timeline", icon: GanttChart },
  gallery: { label: "Gallery", icon: LayoutGrid },
  form: { label: "Form", icon: ListPlus },
};

/**
 * The shared table every module uses (docs/architecture.md → Shared UI):
 * grid, board, calendar, timeline, gallery and form views over the same rows,
 * with search, filters, group-by, sort, saved views and the record drawer.
 */
export function DataView(props: DataViewProps) {
  const {
    table,
    tableKey,
    titleField,
    kanbanField,
    dateField,
    startField,
    endField,
    canEdit = false,
    canCreate = false,
    createDefaults = {},
    createLabel = "New",
    href,
    savedViews = [],
    presets = [],
    emptyText = "Nothing here yet.",
    order,
    parentField,
    completeToggle,
    canDelete = false,
    creatableTables = [],
    noun = "record",
  } = props;
  // Dropdowns that may add to their list: status-style sets the team can extend,
  // and links to tables this person may add to (only Leadership adds a client).
  const fields = useMemo(
    () =>
      props.fields.map((field) => {
        const refTable = field.refTable ?? (field.type === "ref" ? REF_TABLES[field.key] : undefined);
        const creatable =
          canEdit && ((field.type === "select" && isExtendable(field.options)) || (field.type === "ref" && Boolean(refTable) && creatableTables.includes(refTable!)));
        return { ...field, refTable, creatable, person: field.person ?? (field.type === "ref" && PERSON_KEYS.has(field.key)) };
      }),
    [props.fields, canEdit, creatableTables],
  );
  const router = useRouter();
  const available: ViewKind[] = (props.views ?? ["grid"]).filter((view) => view !== "form" || canCreate);
  const [rows, setRows] = useState(props.rows);
  const [source, setSource] = useState(props.rows);
  if (source !== props.rows) {
    // Fresh rows from the server (after a refresh) replace local optimistic edits.
    setSource(props.rows);
    setRows(props.rows);
  }

  const [view, setView] = useState<ViewKind>(props.defaultView ?? available[0] ?? "grid");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [groupBy, setGroupBy] = useState<string | null>(props.defaultGroupBy ?? null);
  const [sort, setSort] = useState<ViewConfig["sort"]>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const byKey = useMemo(() => new Map(fields.map((field) => [field.key, field])), [fields]);
  // Card and bar titles read as people see them: option labels, linked names, DD/MM/YYYY.
  const titleDef = byKey.get(titleField);
  const titleOf = (row: Record<string, unknown>) => (titleDef ? displayText(titleDef, row[titleField]) : String(row[titleField] ?? ""));
  const filterable = fields.filter((field) => (field.type === "select" || field.type === "ref") && !field.hidden).slice(0, 3);
  const groupable = fields.filter((field) => field.type === "select" || field.type === "ref" || field.type === "tags");

  const applyConfig = (config: ViewConfig) => {
    if (config.view && available.includes(config.view)) setView(config.view);
    setGroupBy(config.groupBy ?? null);
    setSort(config.sort ?? null);
    setFilters(config.filters ?? {});
    setSearch(config.search ?? "");
  };

  const visibleRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    let out = rows.filter((row) =>
      Object.entries(filters).every(([key, value]) => {
        if (!value) return true;
        const cell = row[key];
        return Array.isArray(cell) ? cell.includes(value) : String(cell ?? "") === value;
      }),
    );
    if (term) out = out.filter((row) => fields.some((field) => displayText(field, row[field.key]).toLowerCase().includes(term)));
    const field = sort ? byKey.get(sort.key) : undefined;
    if (sort && field) {
      out = [...out].sort((a, b) => {
        const left = sortValue(field, a[sort.key]);
        const right = sortValue(field, b[sort.key]);
        // Empty values always go last, whichever way the column is sorted.
        if (left === "" && right !== "") return 1;
        if (right === "" && left !== "") return -1;
        const result = left < right ? -1 : left > right ? 1 : 0;
        return sort.dir === "asc" ? result : -result;
      });
    } else if (order) {
      out = sortByOrder(out, order);
    }
    return out;
  }, [rows, filters, search, sort, fields, byKey, order]);

  const openRow = rows.find((row) => String(row.id) === openId) ?? null;

  const onOpen = (row: Record<string, unknown>) => {
    if (href) router.push(href.replace("{id}", String(row.id)));
    else setOpenId(String(row.id));
  };

  const patchLocal = (id: string, patch: Record<string, unknown>) =>
    setRows((current) => current.map((row) => (String(row.id) === id ? { ...row, ...patch } : row)));

  const patchField = (row: Record<string, unknown>, key: string, value: unknown, also: Record<string, unknown> = {}) => {
    const id = String(row.id);
    const previous = row[key];
    if (previous === value && !Object.keys(also).length) return;
    const before = Object.fromEntries([key, ...Object.keys(also)].map((name) => [name, row[name]]));
    patchLocal(id, { [key]: value, ...also });
    startTransition(async () => {
      const result = await updateRecord(table, id, { [key]: value, ...also });
      if (!result.ok) {
        patchLocal(id, before);
        setError(result.error);
      } else {
        setError(null);
        router.refresh();
      }
    });
  };

  const remove = (ids: string[]) => {
    const before = rows;
    const gone = new Set(ids);
    // Subtasks go with their parent.
    if (parentField) {
      let grew = true;
      while (grew) {
        grew = false;
        for (const row of rows) {
          const parent = row[parentField];
          if (typeof parent === "string" && gone.has(parent) && !gone.has(String(row.id))) {
            gone.add(String(row.id));
            grew = true;
          }
        }
      }
    }
    setRows((current) => current.filter((row) => !gone.has(String(row.id))));
    setSelected(new Set());
    if (openId && gone.has(openId)) setOpenId(null);
    startTransition(async () => {
      const result = await deleteRecords(table, ids);
      if (!result.ok) {
        setRows(before);
        setError(result.error);
      } else {
        setError(null);
        router.refresh();
      }
    });
  };

  const bulkPatch = (key: string, value: unknown) => {
    const ids = [...selected];
    if (!ids.length) return;
    const before = rows;
    setRows((current) => current.map((row) => (selected.has(String(row.id)) ? { ...row, [key]: value } : row)));
    startTransition(async () => {
      const result = await updateRecords(table, ids, { [key]: value });
      if (!result.ok) {
        setRows(before);
        setError(result.error);
      } else {
        setError(null);
        router.refresh();
      }
    });
  };

  /** Quick add: a new row from a name plus whatever the place it was typed in implies. */
  const quickCreate = (values: Record<string, unknown>) =>
    new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const result = await createRecord(table, { ...createDefaults, ...values });
        if (!result.ok) {
          setError(result.error);
          resolve(false);
          return;
        }
        setError(null);
        // Show it straight away; the refresh brings the full row.
        if (result.data) setRows((current) => [...current, { ...createDefaults, ...values, id: result.data!.id }]);
        router.refresh();
        resolve(true);
      }),
    );
  // Type-a-name-and-Enter adding only works when the title is free text (not a date, option or link).
  const titleIsText = !titleDef || titleDef.type === "text" || titleDef.type === "longtext";
  const missingForQuickAdd = fields.filter(
    (field) => field.inForm && field.required && field.key !== titleField && (createDefaults[field.key] === undefined || createDefaults[field.key] === null),
  );

  const selectToggle = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const bulkFields = fields.filter((field) => !field.hidden && field.editable !== false && (field.type === "select" || field.type === "ref" || field.type === "date")).slice(0, 4);

  const move = (row: Record<string, unknown>, value: string) => {
    if (!kanbanField) return;
    const id = String(row.id);
    const previous = row[kanbanField];
    patchLocal(id, { [kanbanField]: value });
    startTransition(async () => {
      const result = await updateRecord(table, id, { [kanbanField]: value });
      if (!result.ok) {
        patchLocal(id, { [kanbanField]: previous });
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  };

  const create = async (values: Record<string, unknown>) => {
    const missing = fields.filter((field) => field.inForm && field.required && (values[field.key] === null || values[field.key] === undefined || values[field.key] === ""));
    if (missing.length) {
      setError(`Please fill in ${missing.map((field) => field.label).join(", ")}.`);
      return false;
    }
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const result = await createRecord(table, { ...createDefaults, ...values });
        if (!result.ok) {
          setError(result.error);
          resolve(false);
          return;
        }
        setError(null);
        router.refresh();
        setView(available.find((candidate) => candidate !== "form") ?? "grid");
        resolve(true);
      }),
    );
  };

  const save = (shared: boolean) => {
    const name = window.prompt("Name this view", shared ? "Team view" : "My view");
    if (!name) return;
    startTransition(async () => {
      const result = await saveView({ tableKey, name, shared, config: { view, groupBy, sort, filters, search } });
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  };

  const kanban = kanbanField ? byKey.get(kanbanField) : undefined;
  const date = dateField ? byKey.get(dateField) : undefined;
  // A table with one date (shoot days, deadlines) still gets a timeline: one-day bars.
  const start = byKey.get(startField ?? dateField ?? "");
  const end = byKey.get(endField ?? dateField ?? "");
  const toneField = kanban ?? fields.find((field) => field.type === "select" && field.options);
  const activeFilters = Object.values(filters).filter(Boolean).length + (search ? 1 : 0);

  return (
    <div className="flex flex-col gap-3" data-testid={`data-view-${tableKey}`}>
      <div className="flex flex-wrap items-center gap-2">
        {available.length > 1 && (
          <div className="flex rounded-md border bg-card p-0.5" role="tablist" aria-label="Views">
            {available.map((kind) => {
              const Icon = VIEW_META[kind].icon;
              return (
                <button
                  key={kind}
                  role="tab"
                  type="button"
                  aria-selected={view === kind}
                  onClick={() => setView(kind)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
                    view === kind && "bg-secondary text-foreground",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {VIEW_META[kind].label}
                </button>
              );
            })}
          </div>
        )}
        {view !== "form" && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" className="h-8 w-44 pl-8 text-xs" aria-label="Search" />
            </div>
            {filterable.map((field) => (
              <Select
                key={field.key}
                aria-label={`Filter by ${field.label}`}
                value={filters[field.key] ?? ""}
                onChange={(event) => setFilters((prev) => ({ ...prev, [field.key]: event.target.value }))}
                className="h-8 w-auto text-xs"
              >
                <option value="">{field.label}: all</option>
                {fieldOptions(field)
                  .filter((option) => rows.some((row) => String(row[field.key] ?? "") === option.value))
                  .map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
              </Select>
            ))}
            {(view === "grid" || view === "gantt") && groupable.length > 0 && (
              <Select aria-label="Group by" value={groupBy ?? ""} onChange={(event) => setGroupBy(event.target.value || null)} className="h-8 w-auto text-xs">
                <option value="">No grouping</option>
                {groupable.map((field) => (
                  <option key={field.key} value={field.key}>
                    Group by {field.label.toLowerCase()}
                  </option>
                ))}
              </Select>
            )}
            {activeFilters > 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => {
                  setFilters({});
                  setSearch("");
                }}
              >
                <X className="size-3.5" /> Clear
              </Button>
            )}
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          {view !== "form" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-8 text-xs">
                  <Bookmark className="size-3.5" /> Views
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                {presets.length > 0 && <DropdownMenuLabel>Team views</DropdownMenuLabel>}
                {presets.map((preset) => (
                  <DropdownMenuItem key={preset.name} onSelect={() => applyConfig(preset.config)}>
                    {preset.name}
                  </DropdownMenuItem>
                ))}
                {savedViews.length > 0 && <DropdownMenuLabel>Saved</DropdownMenuLabel>}
                {savedViews.map((saved) => (
                  <DropdownMenuItem key={saved.id} onSelect={() => applyConfig(saved.config)}>
                    {saved.name}
                    <span className="ml-auto text-[10px] text-muted-foreground">{saved.shared ? "Shared" : "Mine"}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => save(false)}>Save as my view</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => save(true)}>Save as a shared view</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {canCreate && view !== "form" && available.includes("form") && (
            <Button size="sm" className="h-8 text-xs" onClick={() => setView("form")} data-testid="new-record">
              <Plus className="size-3.5" /> {createLabel}
            </Button>
          )}
        </div>
      </div>

      {canEdit && selected.size > 0 && view === "grid" && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-highlight-soft/40 px-3 py-2 text-xs" data-testid="bulk-bar">
          <span className="font-medium">{selected.size} selected</span>
          <span className="text-muted-foreground">Set for all:</span>
          {bulkFields.map((field) =>
            field.type === "date" ? (
              <label key={field.key} className="flex items-center gap-1.5">
                {field.label}
                <Input type="date" className="h-7 w-36 text-xs" onChange={(event) => event.target.value && bulkPatch(field.key, event.target.value)} />
              </label>
            ) : (
              <Combobox
                key={field.key}
                aria-label={`Set ${field.label.toLowerCase()} for the selected rows`}
                options={fieldOptions(field)}
                value={null}
                onChange={(value) => bulkPatch(field.key, value)}
                allowClear={false}
                pills={field.type === "select"}
                placeholder={field.label}
                className="h-7 w-40 text-xs"
              />
            ),
          )}
          <div className="ml-auto flex items-center gap-2">
            {canDelete && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs text-destructive hover:bg-destructive/10"
                onClick={() => {
                  if (window.confirm(`Delete ${selected.size} ${selected.size === 1 ? noun : `${noun}s`}${parentField ? " and their subtasks" : ""}? This can't be undone.`)) remove([...selected]);
                }}
                data-testid="bulk-delete"
              >
                <Trash2 className="size-3.5" /> Delete
              </Button>
            )}
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSelected(new Set())}>
              Clear selection
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p className="flex items-center justify-between rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {error}
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            <X className="size-4" />
          </button>
        </p>
      )}

      {view !== "form" && visibleRows.length === 0 && !(view === "grid" && canEdit && canCreate && rows.length === 0) ? (
        <p className="rounded-lg border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          {rows.length ? "Nothing matches those filters." : emptyText}
        </p>
      ) : view === "grid" ? (
        <GridView
          rows={visibleRows}
          allRows={rows}
          fields={fields}
          titleField={titleField}
          groupBy={groupBy ? (byKey.get(groupBy) ?? null) : null}
          sort={sort ?? null}
          onSort={(key: string) => setSort((current) => (current?.key === key ? (current.dir === "asc" ? { key, dir: "desc" as const } : null) : { key, dir: "asc" as const }))}
          onOpen={onOpen}
          titleHref={href}
          compact={props.compact}
          canEdit={canEdit}
          canDelete={canDelete}
          onPatch={patchField}
          onDelete={remove}
          onError={setError}
          parentField={parentField}
          completeToggle={completeToggle}
          quickAdd={canEdit && canCreate && titleIsText ? { noun, onAdd: quickCreate, missing: missingForQuickAdd } : undefined}
          selected={selected}
          onSelect={selectToggle}
          summaryKey={kanbanField}
        />
      ) : view === "kanban" && kanban ? (
        <KanbanView
          rows={visibleRows}
          fields={fields}
          field={kanban}
          titleField={titleField}
          titleOf={titleOf}
          canEdit={canEdit}
          onMove={move}
          onOpen={onOpen}
          noun={noun}
          onAdd={canCreate && titleIsText && missingForQuickAdd.length === 0 ? quickCreate : undefined}
        />
      ) : view === "calendar" && date ? (
        <CalendarView rows={visibleRows} dateField={date} titleField={titleField} titleOf={titleOf} toneField={toneField} onOpen={onOpen} />
      ) : view === "gantt" && start && end ? (
        <GanttView
          rows={visibleRows}
          startField={start}
          endField={end}
          titleField={titleField}
          titleOf={titleOf}
          toneField={toneField}
          groupField={groupBy ? (byKey.get(groupBy) ?? null) : null}
          subField={props.ganttSubField ? byKey.get(props.ganttSubField) : undefined}
          milestones={props.ganttMilestones}
          canEdit={canEdit}
          onOpen={onOpen}
          onDates={(row, patch) => {
            const [first, ...rest] = Object.entries(patch);
            if (first) patchField(row, first[0], first[1], Object.fromEntries(rest));
          }}
        />
      ) : view === "gallery" ? (
        <GalleryView rows={visibleRows} fields={fields} titleField={titleField} titleOf={titleOf} galleryFields={props.galleryFields} toneField={toneField} onOpen={onOpen} />
      ) : view === "form" ? (
        <FormView fields={fields} titleKey={titleField} defaults={createDefaults} onSubmit={create} pending={pending} submitLabel={createLabel === "New" ? "Create" : createLabel} />
      ) : null}

      <RecordDrawer
        key={openId ?? "closed"}
        table={table}
        row={openRow}
        fields={fields}
        titleField={titleField}
        canEdit={canEdit}
        canDelete={canDelete}
        onDelete={(id: string) => remove([id])}
        onClose={() => setOpenId(null)}
        onPatch={patchField}
        onOpenRow={(row: Record<string, unknown>) => setOpenId(String(row.id))}
        allRows={rows}
        parentField={parentField}
        completeToggle={completeToggle}
        onAddSub={canCreate ? quickCreate : undefined}
        onError={setError}
        clientComments={props.clientComments}
      />
    </div>
  );
}

export type { FieldDef };
