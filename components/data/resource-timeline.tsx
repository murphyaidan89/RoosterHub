"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

import { updateRecord } from "@/app/actions/records";
import type { Span } from "@/lib/gantt";
import { Gantt, type GanttGroup, type GanttItem } from "./gantt";

/** A timeline bar that, when dragged, changes these date fields on this record. */
export type TimelineItem = GanttItem & { edit?: { table: string; recordId: string; startKey: string; endKey: string } };

/**
 * The resource planner's timeline: one line per person, freelancer or kit,
 * with their projects, leave and shoot days packed onto it. Staff assignments
 * and leave can be dragged; crew and kit follow their shoot day.
 */
export function ResourceTimeline({ items, groups, canEdit }: { items: TimelineItem[]; groups: GanttGroup[]; canEdit: boolean }) {
  const router = useRouter();
  const [local, setLocal] = useState(items);
  const [source, setSource] = useState(items);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  if (source !== items) {
    setSource(items);
    setLocal(items);
  }

  const change = (id: string, span: Span) => {
    const item = local.find((row) => row.id === id);
    if (!item?.edit) return;
    const { table, recordId, startKey, endKey } = item.edit;
    const before = local;
    setLocal((current) => current.map((row) => (row.id === id ? { ...row, ...span } : row)));
    startTransition(async () => {
      const result = await updateRecord(table, recordId, { [startKey]: span.start, [endKey]: span.end });
      if (!result.ok) {
        setLocal(before);
        setError(result.error);
      } else {
        setError(null);
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p className="flex items-center justify-between rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {error}
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            <X className="size-4" />
          </button>
        </p>
      )}
      <Gantt
        items={local.map((item) => ({ ...item, movable: canEdit && Boolean(item.edit), resizable: canEdit && Boolean(item.edit) }))}
        groups={groups}
        layout="lanes"
        heading="Who"
        onChange={canEdit ? change : undefined}
        defaultScale="day"
      />
    </div>
  );
}
