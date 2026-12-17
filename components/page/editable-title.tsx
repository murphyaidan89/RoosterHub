"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

import { updateRecord } from "@/app/actions/records";
import type { TableName } from "@/lib/db/registry";
import { cn } from "@/lib/utils";

/**
 * A page title you click to rename (a project's name on its own page).
 * Enter or clicking away saves, Esc cancels. Read-only when `canEdit` is false.
 */
export function EditableTitle({ table, id, field, value, canEdit, label = "name" }: { table: TableName; id: string; field: string; value: string; canEdit: boolean; label?: string }) {
  const router = useRouter();
  const [saved, setSaved] = useState(value);
  const [source, setSource] = useState(value);
  if (source !== value) {
    setSource(value);
    setSaved(value);
  }
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const done = useRef(false);

  if (!canEdit) return <>{saved}</>;

  const start = () => {
    done.current = false;
    setDraft(saved);
    setError(null);
    setEditing(true);
  };

  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    const next = draft.trim();
    if (!save || next === saved) return;
    if (!next) {
      setError(`The ${label} can't be empty.`);
      return;
    }
    const before = saved;
    setSaved(next);
    startTransition(async () => {
      const result = await updateRecord(table, id, { [field]: next });
      if (!result.ok) {
        setSaved(before);
        setError(result.error);
      } else {
        setError(null);
        router.refresh();
      }
    });
  };

  return (
    <span className="flex flex-col gap-1">
      {editing ? (
        <input
          autoFocus
          value={draft}
          aria-label={`Rename ${label}`}
          data-testid="title-input"
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => {
            if (event.key === "Enter") finish(true);
            if (event.key === "Escape") finish(false);
          }}
          onBlur={() => finish(true)}
          className="-mx-1.5 w-full min-w-64 rounded-md bg-transparent px-1.5 text-2xl font-semibold tracking-tight outline-none ring-2 ring-ring/40"
        />
      ) : (
        <button
          type="button"
          onClick={start}
          title={`Click to rename the ${label}`}
          data-testid="title-edit"
          className={cn("group/title -mx-1.5 inline-flex max-w-full items-center gap-2 rounded-md px-1.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40", pending && "opacity-70")}
        >
          <span className="min-w-0 break-words">{saved}</span>
          <Pencil className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/title:opacity-100 group-focus-visible/title:opacity-100" aria-hidden />
        </button>
      )}
      {error && (
        <span className="text-sm font-normal tracking-normal text-destructive" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
