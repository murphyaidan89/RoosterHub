"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, History, MessageSquare, Pencil } from "lucide-react";

import { addComment, loadRecordExtras, updateRecord, type RecordExtras } from "@/app/actions/records";
import { AiLabel } from "@/components/ai/ai-label";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { formatDateTime } from "@/lib/dates";
import { REGISTRY, type TableName } from "@/lib/db/registry";
import { Cell } from "./format";
import { FieldInput } from "./field-input";
import type { FieldDef } from "./types";

/**
 * The record drawer: every field (editable in place), comments with
 * @mentions and the record's history. Used by every table in the hub.
 */
export function RecordDrawer({
  table,
  row,
  fields,
  titleField,
  canEdit,
  onClose,
  onPatched,
  href,
  clientComments,
}: {
  table: TableName;
  row: Record<string, unknown> | null;
  fields: FieldDef[];
  titleField: string;
  canEdit: boolean;
  onClose: () => void;
  onPatched?: (id: string, patch: Record<string, unknown>) => void;
  href?: string;
  clientComments?: boolean;
}) {
  const router = useRouter();
  const [loaded, setLoaded] = useState<{ id: string; data: RecordExtras } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<unknown>(null);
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
  const title = String(row[titleField] ?? REGISTRY[table].label);

  const save = (field: FieldDef) => {
    if (!id) return;
    const patch = { [field.key]: draft };
    startTransition(async () => {
      const result = await updateRecord(table, id, patch);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onPatched?.(id, patch);
      setEditing(null);
      setError(null);
      router.refresh();
      const fresh = await loadRecordExtras(table, id);
      if (fresh.ok) setExtras(fresh.data ?? null);
    });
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
          <SheetTitle className="pr-8 text-lg leading-snug">{title}</SheetTitle>
          <SheetDescription className="sr-only">Fields, comments and history for this record</SheetDescription>
          {(row.actorType === "agent" || row.aiGenerated === true) && <AiLabel className="mt-2" label="AI drafted" />}
          {href && (
            <Link href={href.replace("{id}", String(row.id))} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
              Open full page <ArrowUpRight className="size-3.5" />
            </Link>
          )}
        </div>

        <dl className="divide-y px-6">
          {fields.map((field) => {
            const editable = canEdit && field.editable !== false && field.type !== "datetime";
            const isEditing = editing === field.key;
            return (
              <div key={field.key} className="grid grid-cols-[8.5rem_1fr] items-start gap-3 py-2.5 text-sm">
                <dt className="pt-1 text-xs text-muted-foreground">{field.label}</dt>
                <dd className="min-w-0">
                  {isEditing ? (
                    <div className="flex flex-col gap-2">
                      <FieldInput field={field} value={draft} onChange={setDraft} autoFocus />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => save(field)} disabled={pending}>
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!editable}
                      onClick={() => {
                        setDraft(row[field.key]);
                        setEditing(field.key);
                      }}
                      className="group flex w-full min-w-0 items-start justify-between gap-2 rounded-md px-1 py-1 text-left enabled:hover:bg-accent disabled:cursor-default"
                    >
                      <span className="min-w-0 whitespace-pre-wrap break-words">
                        <Cell field={field.type === "longtext" ? { ...field, type: "text" } : field} value={row[field.key]} />
                      </span>
                      {editable && <Pencil className="mt-0.5 size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" aria-hidden />}
                    </button>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
        {error && <p className="mx-6 mt-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <section className="mt-4 border-t px-6 py-5" aria-labelledby="comments-heading">
          <h3 id="comments-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <MessageSquare className="size-4 text-muted-foreground" /> Comments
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
            {extras && extras.comments.length === 0 && <li className="text-sm text-muted-foreground">No comments yet.</li>}
          </ul>
          <div className="mt-3 flex flex-col gap-2">
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Add a comment. Type @ and a first name to mention someone."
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
                Comment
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
                  {entry.summary}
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
      </SheetContent>
    </Sheet>
  );
}
