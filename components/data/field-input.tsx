"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createOption, quickCreate } from "@/app/actions/options";
import { PlaceSearch, type Place } from "@/components/places/place-search";
import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Checkbox, Textarea } from "@/components/ui/form";
import { addCustomOption, isExtendable, optionsFor } from "@/lib/labels";
import { CURRENCIES, type Currency } from "@/lib/money";
import { Select } from "@/components/ui/form";
import { rememberLabel } from "./created-labels";
import type { FieldDef } from "./types";

type Money = { amountCents: number; currency: Currency };

const NOUNS: Record<string, string> = { clients: "client", locations: "location", contacts: "contact" };

/** The choices for a select or linked field, as the dropdown shows them. */
export function fieldOptions(field: FieldDef): ComboOption[] {
  if (field.type === "select" && field.options) return optionsFor(field.options).map((option) => ({ ...option }));
  return Object.entries(field.refLabels ?? {})
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([value, label]) => ({ value, label }));
}

/**
 * "+ Add" for a dropdown, where the person may: a new option in a status-style
 * list, or a new client/location/contact from its name. Null when not allowed.
 */
export function useCreateFor(field: FieldDef, onError?: (message: string) => void): { onCreate?: (label: string) => Promise<ComboOption | null>; noun: string } {
  const router = useRouter();
  if (!field.creatable) return { noun: "option" };
  if (field.type === "select" && isExtendable(field.options)) {
    const set = field.options;
    return {
      noun: field.label.toLowerCase(),
      onCreate: async (label) => {
        const result = await createOption({ set, label });
        if (!result.ok) {
          onError?.(result.error);
          return null;
        }
        addCustomOption(result.data);
        router.refresh();
        return { value: result.data.value, label: result.data.label, tone: result.data.tone };
      },
    };
  }
  if (field.type === "ref" && field.refTable && NOUNS[field.refTable]) {
    const table = field.refTable as "clients" | "locations" | "contacts";
    return {
      noun: NOUNS[table],
      onCreate: async (label) => {
        const result = await quickCreate({ table, name: label });
        if (!result.ok) {
          onError?.(result.error);
          return null;
        }
        rememberLabel(result.data.id, result.data.label);
        router.refresh();
        return { value: result.data.id, label: result.data.label };
      },
    };
  }
  return { noun: "option" };
}

/** The text a place field keeps, and the other fields picking a place sets. */
export function placePatch(field: FieldDef, place: Place): { text: string; also: Record<string, unknown> } {
  const spec = field.place ?? { lat: "lat", lng: "lng" };
  const text = spec.text === "name" ? place.name : place.address || place.name;
  return { text, also: { [spec.lat]: place.lat, [spec.lng]: place.lng } };
}

/** A place field in a form: the saved text, or the place search to pick a new one. */
function PlaceFieldInput({ field, value, onChange, onPatch, id }: { field: FieldDef; value: unknown; onChange: (value: unknown) => void; onPatch?: (patch: Record<string, unknown>) => void; id?: string }) {
  const [picked, setPicked] = useState<Place | null>(null);
  const [changing, setChanging] = useState(false);
  const text = typeof value === "string" ? value : "";
  if (text && !picked && !changing) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm">
        <span className="min-w-0 truncate">{text}</span>
        <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setChanging(true)}>
          Change
        </button>
      </div>
    );
  }
  return (
    <PlaceSearch
      id={id}
      ariaLabel={field.label}
      value={picked}
      autoFocus={changing}
      mapHeight={160}
      onChange={(place) => {
        setPicked(place);
        setChanging(!place);
        if (!place) return onChange("");
        const { text: next, also } = placePatch(field, place);
        onChange(next);
        onPatch?.({ ...also, __placeName: place.name });
      }}
    />
  );
}

/** One editable control per field type, shared by the drawer and form view. */
export function FieldInput({
  field,
  value,
  onChange,
  id,
  autoFocus,
  onError,
  onPatch,
}: {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
  autoFocus?: boolean;
  onError?: (message: string) => void;
  /** Other fields to set at the same time (a place sets its coordinates). `__placeName` is the picked place's name. */
  onPatch?: (patch: Record<string, unknown>) => void;
}) {
  const { onCreate, noun } = useCreateFor(field, onError);
  switch (field.type) {
    case "place":
      return <PlaceFieldInput field={field} value={value} onChange={onChange} onPatch={onPatch} id={id} />;
    case "select":
    case "ref":
      return (
        <Combobox
          id={id}
          aria-label={field.label}
          options={fieldOptions(field)}
          value={value === null || value === undefined ? null : String(value)}
          onChange={(next) => onChange(next)}
          onCreate={onCreate}
          createNoun={noun}
          allowClear={!field.required}
          pills={field.type === "select"}
          placeholder={`Choose ${field.label.toLowerCase()}`}
        />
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
          defaultValue={Array.isArray(value) ? value.join(", ") : ""}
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
