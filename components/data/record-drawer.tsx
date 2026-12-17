"use client";

import { readableSummary } from "@/lib/activity/summary";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowUpRight, Circle, CircleCheck, History, ListTree, MessageSquare, PanelRightOpen, Plus, Trash2 } from "lucide-react";

import { addComment, loadRecordExtras, type RecordExtras } from "@/app/actions/records";
import { AiLabel } from "@/components/ai/ai-label";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { formatDateTime } from "@/lib/dates";
import { REGISTRY, type TableName } from "@/lib/db/registry";
import { hasPoint, MapPreview } from "@/components/places/map-preview";
import { InlineCell } from "./inline-cell";
import { displayText } from "./format";
import type { FieldDef } from "./types";

type Row = Record<string, unknown>;

/**
 * The record drawer: every field (click to change, saves itself), subtasks,
 * comments with @mentions and the record's history. Used by every table.
 */
export function RecordDrawer({
  table,
  row,
  fields,
  titleField,
  canEdit,
  canDelete,
  onDelete,
  onClose,
  onPatch,
  onOpenRow,
  allRows = [],
  parentField,
  completeToggle,
  onAddSub,
  onError,
  href,
  clientComments,
}: {
  table: TableName;
  row: Row | null;
  fields: FieldDef[];
  titleField: string;
  canEdit: boolean;
  canDelete?: boolean;
  onDelete?: (id: string) => void;
  onClose: () => void;
  onPatch: (row: Row, key: string, value: unknown, also?: Record<string, unknown>) => void;
  onOpenRow?: (row: Row) => void;
  allRows?: Row[];
  parentField?: string;
  completeToggle?: { key: string; done: string; open: string };
  onAddSub?: (values: Row) => Promise<boolean>;
  onError?: (message: string) => void;
  href?: string;
  clientComments?: boolean;
}) {
  const [loaded, setLoaded] = useState<{ id: string; data: RecordExtras } | null>(null);
  const [subText, setSubText] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [comment, setComment] = useState("");
  const [audience, setAudience] = useState<"internal" | "client">("internal");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = row ? String(row.id) : null;

  useEffect(() => {
    let live = true;
    if (!id) return;
    loadRecordExtras(table, id).then((result) => {
      if (live && result.ok && result.data) setLoaded({ id, data: result.data });
    });
    return () => {
      live = false;
    };
  }, [table, id]);
  const extras = loaded && loaded.id === id ? loaded.data : null;
  const setExtras = (data: RecordExtras | null) => id && data && setLoaded({ id, data });

  if (!row) return null;
  const titleDef = fields.find((field) => field.key === titleField);
  const title = (titleDef ? displayText(titleDef, row[titleField]) : String(row[titleField] ?? "")) || REGISTRY[table].label;

  const report = (message: string) => {
    setError(message);
    onError?.(message);
  };
  const subtasks = parentField && id ? allRows.filter((candidate) => candidate[parentField] === id) : [];
  const parent = parentField && typeof row[parentField] === "string" ? allRows.find((candidate) => candidate.id === row[parentField]) : undefined;

  const addSub = async () => {
    const text = subText.trim();
    if (!text || !onAddSub || !parentField || !id) return;
    const ok = await onAddSub({
      [titleField]: text,
      [parentField]: id,
      ...("projectId" in row ? { projectId: row.projectId } : {}),
      ...("phase" in row ? { phase: row.phase } : {}),
    });
    if (ok) setSubText("");
    const fresh = await loadRecordExtras(table, id);
    if (fresh.ok) setExtras(fresh.data ?? null);
  };

  const postComment = () => {
    if (!id || !comment.trim()) return;
    startTransition(async () => {
      const result = await addComment({
        table,
        id,
        body: comment,
        projectId: typeof row.projectId === "string" ? row.projectId : table === "projects" ? id : null,
        audience,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setComment("");
      const fresh = await loadRecordExtras(table, id);
      if (fresh.ok) setExtras(fresh.data ?? null);
    });
  };

  return (
    <Sheet open={Boolean(row)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="gap-0 overflow-y-auto sm:max-w-lg" data-testid="record-drawer">
        <div className="sticky top-0 z-10 border-b bg-background/95 px-6 py-4 backdrop-blur">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{REGISTRY[table].label}</p>
          {parent && onOpenRow && (
            <button type="button" onClick={() => onOpenRow(parent)} className="mb-1 text-xs text-muted-foreground hover:text-foreground">
              Subtask of {String(parent[titleField] ?? "")}
            </button>
          )}
          <SheetTitle className="pr-8 text-lg leading-snug">
            {titleDef && canEdit ? (
              <InlineCell field={titleDef} value={row[titleField]} canEdit={canEdit} onSave={(value) => onPatch(row, titleField, value)} onError={report} emphasis className="text-lg" />
            ) : (
              title
            )}
          </SheetTitle>
          <SheetDescription className="sr-only">Fields, comments and history for this record</SheetDescription>
          {(row.actorType === "agent" || row.aiGenerated === true) && <AiLabel className="mt-2" label="AI drafted" />}
          {href && (
            <Link href={href.replace("{id}", String(row.id))} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
              Open full page <ArrowUpRight className="size-3.5" />
            </Link>
          )}
        </div>

        <dl className="divide-y px-6">
          {fields
            .filter((field) => field.key !== titleField)
            .map((field) => (
              <div key={field.key} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 py-1.5 text-sm">
                <dt className="text-xs text-muted-foreground">{field.label}</dt>
                <dd className="min-w-0">
                  <InlineCell
                    field={field}
                    value={row[field.key]}
                    canEdit={canEdit}
                    onSave={(value, also) => onPatch(row, field.key, value, also)}
                    onError={report}
                    placeholder="Add…"
                    multiline
                  />
                </dd>
              </div>
            ))}
        </dl>

        {(() => {
          // A record with a place field (a location, a crew member's base) shows where it is.
          const spec = fields.find((field) => field.type === "place")?.place;
          const lat = spec ? Number(row[spec.lat]) : NaN;
          const lng = spec ? Number(row[spec.lng]) : NaN;
          return spec && hasPoint({ lat, lng }) ? <MapPreview place={{ lat, lng, name: String(row[titleField] ?? "") }} height={180} className="border-t px-6 py-4" /> : null;
        })()}

        {parentField && (
          <section className="mt-2 border-t px-6 py-4" aria-labelledby="subtasks-heading" data-testid="drawer-subtasks">
            <h3 id="subtasks-heading" className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <ListTree className="size-4 text-muted-foreground" /> Subtasks
              {subtasks.length > 0 && <span className="font-normal text-muted-foreground">· {subtasks.length}</span>}
            </h3>
            <ul className="flex flex-col">
              {subtasks.map((sub) => {
                const done = completeToggle ? sub[completeToggle.key] === completeToggle.done : false;
                return (
                  <li key={String(sub.id)} className="group/sub flex items-center gap-1.5 rounded-md py-0.5 hover:bg-accent/40">
                    {completeToggle && (
                      <button
                        type="button"
                        disabled={!canEdit}
                        aria-label={done ? "Mark as not done" : "Mark as done"}
                        className={done ? "text-success" : "text-muted-foreground hover:text-success"}
                        onClick={() => onPatch(sub, completeToggle.key, done ? completeToggle.open : completeToggle.done)}
                      >
                        {done ? <CircleCheck className="size-4" /> : <Circle className="size-4" />}
                      </button>
                    )}
                    {titleDef && (
                      <InlineCell
                        field={titleDef}
                        value={sub[titleField]}
                        canEdit={canEdit}
                        onSave={(value) => onPatch(sub, titleField, value)}
                        onError={report}
                        className={done ? "flex-1 text-muted-foreground line-through" : "flex-1"}
                      />
                    )}
                    {onOpenRow && (
                      <button type="button" aria-label="Open subtask" className="grid size-6 place-items-center rounded text-muted-foreground opacity-0 hover:bg-accent group-hover/sub:opacity-100" onClick={() => onOpenRow(sub)}>
                        <PanelRightOpen className="size-3.5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {canEdit && onAddSub && (
              <div className="mt-1 flex items-center gap-2 px-0.5">
                <Plus className="size-3.5 text-muted-foreground" aria-hidden />
                <input
                  value={subText}
                  onChange={(event) => setSubText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void addSub();
                  }}
                  placeholder="Add a subtask and press Enter"
                  aria-label="Add a subtask"
                  className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
                />
              </div>
            )}
          </section>
        )}
        {error && <p className="mx-6 mt-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <section className="mt-4 border-t px-6 py-5" aria-labelledby="comments-heading">
          <h3 id="comments-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <MessageSquare className="size-4 text-muted-foreground" /> Updates
          </h3>
          <ul className="flex flex-col gap-3">
            {extras?.comments.map((item) => (
              <li key={item.id} className="flex gap-2.5">
                <Avatar name={item.authorName} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{item.authorName}</span> · {formatDateTime(item.createdAt)}
                    {item.audience === "client" && <span className="ml-1.5 rounded bg-info-soft px-1 text-[10px] text-info">Client can see</span>}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm">{item.body}</p>
                </div>
              </li>
            ))}
            {extras && extras.comments.length === 0 && <li className="text-sm text-muted-foreground">No updates yet.</li>}
          </ul>
          <div className="mt-3 flex flex-col gap-2">
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Write an update. Type @ and a first name to mention someone."
              className="min-h-16"
            />
            <div className="flex items-center justify-between gap-2">
              {clientComments ? (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={audience === "client"} onChange={(event) => setAudience(event.target.checked ? "client" : "internal")} />
                  Visible to the client
                </label>
              ) : (
                <span className="text-xs text-muted-foreground">Internal: only the team sees this</span>
              )}
              <Button size="sm" onClick={postComment} disabled={pending || !comment.trim()}>
                Post update
              </Button>
            </div>
          </div>
        </section>

        <section className="border-t px-6 py-5" aria-labelledby="history-heading">
          <h3 id="history-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <History className="size-4 text-muted-foreground" /> History
          </h3>
          <ul className="flex flex-col gap-2 text-xs">
            {extras?.activity.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3">
                <span>
                  {readableSummary(entry.summary, entry.field)}
                  {entry.field && entry.oldValue !== null && (
                    <span className="text-muted-foreground">
                      {" "}
                      ({entry.oldValue} → {entry.newValue})
                    </span>
                  )}
                  {entry.actorType === "agent" && <AiLabel className="ml-1.5" />}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{formatDateTime(entry.createdAt)}</span>
              </li>
            ))}
            {extras && extras.activity.length === 0 && <li className="text-muted-foreground">No changes recorded yet.</li>}
          </ul>
        </section>
        {canEdit && canDelete && onDelete && id && (
          <section className="border-t px-6 py-5">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>
                  Delete this {REGISTRY[table].label.toLowerCase()}
                  {subtasks.length ? ` and its ${subtasks.length} subtask${subtasks.length === 1 ? "" : "s"}` : ""}? This can&apos;t be undone.
                </span>
                <Button size="sm" variant="destructive" onClick={() => onDelete(id)} data-testid="drawer-confirm-delete">
                  Delete
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirmDelete(true)} data-testid="drawer-delete">
                <Trash2 className="size-3.5" /> Delete {REGISTRY[table].label.toLowerCase()}
              </Button>
            )}
          </section>
        )}
      </SheetContent>
    </Sheet>
  );
}
