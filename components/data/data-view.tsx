"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, CalendarDays, Columns3, GanttChart, LayoutGrid, ListPlus, Plus, Rows3, Search, X } from "lucide-react";

import { createRecord, saveView, updateRecord } from "@/app/actions/records";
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
import { OPTIONS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { displayText, sortValue } from "./format";
import { RecordDrawer } from "./record-drawer";
import type { DataViewProps, FieldDef, ViewConfig, ViewKind } from "./types";
import { CalendarView, FormView, GalleryView, GanttView, GridView, KanbanView } from "./views";

const VIEW_META: Record<ViewKind, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  grid: { label: "Grid", icon: Rows3 },
  kanban: { label: "Board", icon: Columns3 },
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
    fields,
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
  } = props;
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
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [sort, setSort] = useState<ViewConfig["sort"]>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byKey = useMemo(() => new Map(fields.map((field) => [field.key, field])), [fields]);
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
    if (sort) {
      const field = byKey.get(sort.key);
      if (field) {
        out = [...out].sort((a, b) => {
          const left = sortValue(field, a[sort.key]);
          const right = sortValue(field, b[sort.key]);
          const order = left < right ? -1 : left > right ? 1 : 0;
          return sort.dir === "asc" ? order : -order;
        });
      }
    }
    return out;
  }, [rows, filters, search, sort, fields, byKey]);

  const openRow = rows.find((row) => String(row.id) === openId) ?? null;

  const onOpen = (row: Record<string, unknown>) => {
    if (href) router.push(href.replace("{id}", String(row.id)));
    else setOpenId(String(row.id));
  };

  const patchLocal = (id: string, patch: Record<string, unknown>) =>
    setRows((current) => current.map((row) => (String(row.id) === id ? { ...row, ...patch } : row)));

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
  const start = startField ? byKey.get(startField) : undefined;
  const end = endField ? byKey.get(endField) : undefined;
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
                {(field.options ? OPTIONS[field.options] : Object.entries(field.refLabels ?? {}).map(([value, label]) => ({ value, label })))
                  .filter((option) => rows.some((row) => String(row[field.key] ?? "") === option.value))
                  .map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
              </Select>
            ))}
            {view === "grid" && groupable.length > 0 && (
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

      {error && (
        <p className="flex items-center justify-between rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {error}
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            <X className="size-4" />
          </button>
        </p>
      )}

      {view !== "form" && visibleRows.length === 0 ? (
        <p className="rounded-lg border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          {rows.length ? "Nothing matches those filters." : emptyText}
        </p>
      ) : view === "grid" ? (
        <GridView
          rows={visibleRows}
          fields={fields}
          titleField={titleField}
          groupBy={groupBy ? (byKey.get(groupBy) ?? null) : null}
          sort={sort ?? null}
          onSort={(key) => setSort((current) => (current?.key === key ? (current.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }))}
          onOpen={onOpen}
          compact={props.compact}
        />
      ) : view === "kanban" && kanban ? (
        <KanbanView rows={visibleRows} fields={fields} field={kanban} titleField={titleField} canEdit={canEdit} onMove={move} onOpen={onOpen} />
      ) : view === "calendar" && date ? (
        <CalendarView rows={visibleRows} dateField={date} titleField={titleField} toneField={toneField} onOpen={onOpen} />
      ) : view === "gantt" && start && end ? (
        <GanttView rows={visibleRows} startField={start} endField={end} titleField={titleField} toneField={toneField} onOpen={onOpen} />
      ) : view === "gallery" ? (
        <GalleryView rows={visibleRows} fields={fields} titleField={titleField} galleryFields={props.galleryFields} toneField={toneField} onOpen={onOpen} />
      ) : view === "form" ? (
        <FormView fields={fields} defaults={createDefaults} onSubmit={create} pending={pending} submitLabel={createLabel === "New" ? "Create" : createLabel} />
      ) : null}

      <RecordDrawer
        key={openId ?? "closed"}
        table={table}
        row={openRow}
        fields={fields}
        titleField={titleField}
        canEdit={canEdit}
        onClose={() => setOpenId(null)}
        onPatched={patchLocal}
        clientComments={props.clientComments}
      />
    </div>
  );
}

export type { FieldDef };
