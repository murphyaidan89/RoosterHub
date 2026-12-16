import Link from "next/link";

import { formatDate, formatDateTime } from "@/lib/dates";
import { optionLabel } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { safeUrl } from "@/lib/utils";
import type { Currency } from "@/lib/money";
import { Avatar } from "@/components/ui/avatar";
import { createdLabel } from "./created-labels";
import { StatusPill } from "./pill";
import type { FieldDef } from "./types";

type MoneyValue = { amountCents: number; currency: Currency };

/** Plain text for a value: used for search, sort and the calendar. */
export function displayText(field: FieldDef, value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  switch (field.type) {
    case "select":
      return field.options ? optionLabel(field.options, String(value)) : String(value);
    case "ref":
      return field.refLabels?.[String(value)] ?? createdLabel(String(value)) ?? "";
    case "date":
      return formatDate(`${value}T12:00:00Z`);
    case "datetime":
      return formatDateTime(String(value));
    case "money":
      return formatMoney((value as MoneyValue).amountCents, (value as MoneyValue).currency);
    case "bool":
      return value ? "Yes" : "No";
    case "tags":
      return (value as string[]).join(", ");
    default:
      return String(value);
  }
}

/** Sort key: dates and numbers sort naturally, everything else by its label. */
export function sortValue(field: FieldDef, value: unknown): string | number {
  if (value === null || value === undefined) return "";
  if (field.type === "number") return Number(value);
  if (field.type === "money") return (value as MoneyValue).amountCents;
  if (field.type === "date" || field.type === "datetime") return String(value);
  if (field.type === "select" && field.options) {
    return String(value);
  }
  return displayText(field, value).toLowerCase();
}

export function Cell({ field, value }: { field: FieldDef; value: unknown }) {
  if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) {
    return <span className="text-muted-foreground/60">—</span>;
  }
  switch (field.type) {
    case "select":
      return field.options ? <StatusPill set={field.options} value={String(value)} /> : <span>{String(value)}</span>;
    case "ref": {
      const label = field.refLabels?.[String(value)] ?? createdLabel(String(value)) ?? "";
      if (field.refHref && label) {
        return (
          <Link
            href={field.refHref.replace("{id}", String(value))}
            onClick={(event) => event.stopPropagation()}
            className="underline-offset-2 hover:underline"
          >
            {label}
          </Link>
        );
      }
      if (field.person && label) {
        return (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Avatar name={label} className="size-6 text-[10px]" />
            <span className="truncate">{label}</span>
          </span>
        );
      }
      return <span>{label || "—"}</span>;
    }
    case "money":
      return <span className="tabular-nums">{displayText(field, value)}</span>;
    case "bool":
      return <span className={value ? "text-success" : "text-muted-foreground"}>{value ? "Yes" : "No"}</span>;
    case "tags":
      return (
        <span className="flex flex-wrap gap-1">
          {(value as string[]).map((tag, index) => (
            <span key={`${tag}-${index}`} className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-secondary-foreground">
              {tag}
            </span>
          ))}
        </span>
      );
    case "url":
      return (
        <a href={safeUrl(value)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="text-info underline-offset-2 hover:underline">
          Open link
        </a>
      );
    case "longtext":
      return <span className="line-clamp-2 text-muted-foreground">{String(value)}</span>;
    case "date":
    case "datetime":
      return <span className="tabular-nums">{displayText(field, value)}</span>;
    default:
      return <span>{displayText(field, value)}</span>;
  }
}
