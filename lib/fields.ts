import type { FieldDef } from "@/components/data/types";
import type { OptionSet } from "@/lib/labels";

/**
 * Short builders for the field lists each page hands to the shared table.
 * Every field is editable unless marked `ro`.
 */
type Extra = Partial<Omit<FieldDef, "key" | "label" | "type">>;

const base = (key: string, label: string, type: FieldDef["type"], extra: Extra = {}): FieldDef => ({
  key,
  label,
  type,
  editable: true,
  ...extra,
});

export const f = {
  text: (key: string, label: string, extra?: Extra) => base(key, label, "text", extra),
  long: (key: string, label: string, extra?: Extra) => base(key, label, "longtext", { hidden: true, ...extra }),
  num: (key: string, label: string, extra?: Extra) => base(key, label, "number", extra),
  date: (key: string, label: string, extra?: Extra) => base(key, label, "date", extra),
  datetime: (key: string, label: string, extra?: Extra) => base(key, label, "datetime", { editable: false, ...extra }),
  money: (key: string, label: string, extra?: Extra) => base(key, label, "money", extra),
  bool: (key: string, label: string, extra?: Extra) => base(key, label, "bool", extra),
  tags: (key: string, label: string, extra?: Extra) => base(key, label, "tags", extra),
  place: (key: string, label: string, place: NonNullable<FieldDef["place"]>, extra?: Extra) => base(key, label, "place", { place, ...extra }),
  url: (key: string, label: string, extra?: Extra) => base(key, label, "url", { hidden: true, ...extra }),
  sel: (key: string, label: string, options: OptionSet, extra?: Extra) => base(key, label, "select", { options, ...extra }),
  ref: (key: string, label: string, refLabels: Record<string, string>, refHref?: string, extra?: Extra) =>
    base(key, label, "ref", { refLabels, refHref, ...extra }),
};

/** Mark fields as part of the create form. */
export function inForm(fields: FieldDef[], keys: string[], required: string[] = []): FieldDef[] {
  return fields.map((field) => ({
    ...field,
    inForm: keys.includes(field.key) || field.inForm,
    required: required.includes(field.key) || field.required,
  }));
}

export function readOnly(fields: FieldDef[]): FieldDef[] {
  return fields.map((field) => ({ ...field, editable: false }));
}
