"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { updateRecord } from "@/app/actions/records";
import type { TableName } from "@/lib/db/registry";
import { isExtendable } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { InlineCell } from "./inline-cell";
import type { FieldDef } from "./types";

/**
 * One record's fields laid out as a panel, each one click-to-change and saved
 * straight away (e.g. a project's stage, dates and producer on its page).
 */
export function RecordFields({
  table,
  row: initial,
  fields,
  canEdit,
  creatableTables = [],
  className,
}: {
  table: TableName;
  row: Record<string, unknown>;
  fields: FieldDef[];
  canEdit: boolean;
  creatableTables?: TableName[];
  className?: string;
}) {
  const router = useRouter();
  const [row, setRow] = useState(initial);
  const [source, setSource] = useState(initial);
  if (source !== initial) {
    setSource(initial);
    setRow(initial);
  }
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const id = String(row.id);

  const save = (key: string, value: unknown, also: Record<string, unknown> = {}) => {
    const before = Object.fromEntries([key, ...Object.keys(also)].map((name) => [name, row[name]]));
    setRow((current) => ({ ...current, [key]: value, ...also }));
    startTransition(async () => {
      const result = await updateRecord(table, id, { [key]: value, ...also });
      if (!result.ok) {
        setRow((current) => ({ ...current, ...before }));
        setError(result.error);
      } else {
        setError(null);
        router.refresh();
      }
    });
  };

  return (
    <div className={cn("flex flex-col gap-2", className)} data-testid={`record-fields-${table}`}>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => {
          const creatable =
            canEdit && ((field.type === "select" && isExtendable(field.options)) || (field.type === "ref" && Boolean(field.refTable) && creatableTables.includes(field.refTable!)));
          return (
            <div key={field.key} className={cn("grid grid-cols-[7.5rem_1fr] items-center gap-2 py-1 text-sm", field.type === "longtext" && "sm:col-span-2 lg:col-span-3")}>
              <dt className="text-xs text-muted-foreground">{field.label}</dt>
              <dd className="min-w-0">
                <InlineCell field={{ ...field, creatable }} value={row[field.key]} canEdit={canEdit} onSave={(value, also) => save(field.key, value, also)} onError={setError} placeholder="Add…" multiline />
              </dd>
            </div>
          );
        })}
      </dl>
      {error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
