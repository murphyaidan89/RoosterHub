"use client";

import { Input } from "@/components/ui/input";
import { Checkbox, Select, Textarea } from "@/components/ui/form";
import { OPTIONS } from "@/lib/labels";
import { CURRENCIES, type Currency } from "@/lib/money";
import type { FieldDef } from "./types";

type Money = { amountCents: number; currency: Currency };

/** One editable control per field type, shared by the drawer and form view. */
export function FieldInput({
  field,
  value,
  onChange,
  id,
  autoFocus,
}: {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
  autoFocus?: boolean;
}) {
  switch (field.type) {
    case "select":
      return (
        <Select id={id} value={String(value ?? "")} onChange={(event) => onChange(event.target.value || null)} autoFocus={autoFocus}>
          {!field.required && <option value="">—</option>}
          {(field.options ? OPTIONS[field.options] : []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      );
    case "ref":
      return (
        <Select id={id} value={String(value ?? "")} onChange={(event) => onChange(event.target.value || null)} autoFocus={autoFocus}>
          {!field.required && <option value="">—</option>}
          {Object.entries(field.refLabels ?? {})
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </Select>
      );
    case "date":
      return <Input id={id} type="date" value={String(value ?? "")} onChange={(event) => onChange(event.target.value || null)} autoFocus={autoFocus} />;
    case "number":
      return (
        <Input
          id={id}
          type="number"
          step="any"
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
          autoFocus={autoFocus}
        />
      );
    case "money": {
      const money = (value as Money | null) ?? { amountCents: 0, currency: "EUR" as Currency };
      return (
        <div className="flex gap-2">
          <Input
            id={id}
            type="number"
            step="0.01"
            value={(money.amountCents / 100).toString()}
            onChange={(event) => onChange({ ...money, amountCents: Math.round(Number(event.target.value || 0) * 100) })}
            autoFocus={autoFocus}
          />
          <Select className="w-24" value={money.currency} onChange={(event) => onChange({ ...money, currency: event.target.value as Currency })}>
            {CURRENCIES.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </Select>
        </div>
      );
    }
    case "bool":
      return <Checkbox id={id} checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />;
    case "tags":
      return (
        <Input
          id={id}
          value={Array.isArray(value) ? value.join(", ") : ""}
          placeholder="Comma-separated"
          onChange={(event) =>
            onChange(
              event.target.value
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean),
            )
          }
          autoFocus={autoFocus}
        />
      );
    case "longtext":
      return <Textarea id={id} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} autoFocus={autoFocus} />;
    default:
      return <Input id={id} type={field.type === "url" ? "url" : "text"} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} autoFocus={autoFocus} />;
  }
}
