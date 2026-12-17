"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

import { updateRecord } from "@/app/actions/records";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Item = { time: string; item: string; props?: string };

/** The day's running order, edited in place and saved on the shoot day. */
export function RunningOrder({ shootDayId, items, canEdit }: { shootDayId: string; items: Item[]; canEdit: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState(items);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!editing) {
    return (
      <div className="flex flex-col gap-3">
        <ol className="flex flex-col gap-1.5 text-sm">
          {items.map((row, index) => (
            <li key={index} className="flex gap-3">
              <span className="w-12 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{row.time}</span>
              <span>
                {row.item}
                {row.props ? <span className="text-muted-foreground"> · Props: {row.props}</span> : null}
              </span>
            </li>
          ))}
        </ol>
        {items.length === 0 && <p className="text-sm text-muted-foreground">No running order yet.</p>}
        {canEdit && (
          <Button size="sm" variant="outline" className="self-start" onClick={() => setEditing(true)}>
            Edit running order
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, index) => (
        <div key={index} className="flex gap-2">
          <Input className="w-24" value={row.time} onChange={(e) => setRows((prev) => prev.map((r, i) => (i === index ? { ...r, time: e.target.value } : r)))} aria-label="Time" />
          <Input value={row.item} onChange={(e) => setRows((prev) => prev.map((r, i) => (i === index ? { ...r, item: e.target.value } : r)))} aria-label="What happens" placeholder="What happens" />
          <Input className="w-56" value={row.props ?? ""} onChange={(e) => setRows((prev) => prev.map((r, i) => (i === index ? { ...r, props: e.target.value } : r)))} aria-label="Props needed" placeholder="Props needed" />
          <Button size="icon" variant="ghost" aria-label="Remove" onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}>
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => setRows((prev) => [...prev, { time: "", item: "" }])}>
          <Plus className="size-4" /> Add
        </Button>
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const clean = rows
                .filter((row) => row.item.trim())
                .map(({ time, item, props }) => (props?.trim() ? { time, item, props: props.trim() } : { time, item }))
                .sort((a, b) => a.time.localeCompare(b.time));
              const result = await updateRecord("shootDays", shootDayId, { runningOrder: clean });
              if (!result.ok) setError(result.error);
              else {
                setEditing(false);
                router.refresh();
              }
            })
          }
        >
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => (setRows(items), setEditing(false))}>
          Cancel
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
