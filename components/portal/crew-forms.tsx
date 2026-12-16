"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { submitFreelancerInvoice, toggleShot } from "@/app/actions/portal";
import { updateRecord } from "@/app/actions/records";
import { FieldInput } from "@/components/data/field-input";
import type { FieldDef } from "@/components/data/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function InvoiceForm({ jobs }: { jobs: { id: string; label: string }[] }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (key: string) => (event: { target: { value: string } }) => setValues((prev) => ({ ...prev, [key]: event.target.value }));
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="text-sm font-semibold">Submit an invoice</h2>
      <Field label="Job">
        <Select value={values.bookingId ?? ""} onChange={set("bookingId")}>
          <option value="">Choose the job</option>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Your invoice number">
          <Input value={values.reference ?? ""} onChange={set("reference")} />
        </Field>
        <Field label="Amount (€, ex VAT)">
          <Input type="number" step="0.01" min="0" value={values.euro ?? ""} onChange={set("euro")} />
        </Field>
      </div>
      <Field label="Notes">
        <Input value={values.description ?? ""} onChange={set("description")} placeholder="Day rate plus mileage, for example" />
      </Field>
      {result && <p className={result.ok ? "text-sm text-success" : "text-sm text-destructive"}>{result.text}</p>}
      <Button
        className="self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const outcome = await submitFreelancerInvoice({ bookingId: values.bookingId ?? "", reference: values.reference ?? "", euro: Number(values.euro ?? 0), description: values.description });
            setResult(outcome.ok ? { ok: true, text: outcome.message } : { ok: false, text: outcome.error });
            if (outcome.ok) {
              setValues({});
              router.refresh();
            }
          })
        }
      >
        {pending && <Loader2 className="size-4 animate-spin" />} Submit invoice
      </Button>
    </Card>
  );
}

export function ShotList({ shots }: { shots: { id: string; number: number; description: string; place: string; timeOfDay: string; done: boolean }[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<string, boolean>>(Object.fromEntries(shots.map((shot) => [shot.id, shot.done])));
  const [, start] = useTransition();
  return (
    <ul className="flex flex-col divide-y">
      {shots.map((shot) => (
        <li key={shot.id}>
          <label className="flex cursor-pointer items-start gap-3 py-2.5 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-5 accent-[var(--success)]"
              checked={done[shot.id]}
              onChange={(e) => {
                const value = e.target.checked;
                setDone((prev) => ({ ...prev, [shot.id]: value }));
                start(async () => {
                  await toggleShot(shot.id, value);
                  router.refresh();
                });
              }}
            />
            <span className={cn(done[shot.id] && "text-muted-foreground line-through")}>
              <span className="font-medium">{shot.number}.</span> {shot.description}
              <span className="block text-xs text-muted-foreground">
                {shot.place} · {shot.timeOfDay}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

const PROFILE_FIELDS: { key: string; label: string; list?: boolean; number?: boolean }[] = [
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
  { key: "baseTown", label: "Based in" },
  { key: "travelRadiusMiles", label: "How far you'll travel (miles)", number: true },
  { key: "roles", label: "Roles you do", list: true },
  { key: "kit", label: "Kit you own", list: true },
  { key: "showreelUrl", label: "Showreel link" },
];

const BASE_TOWN: FieldDef = { key: "baseTown", label: "Based in", type: "place", editable: true, place: { lat: "lat", lng: "lng", text: "name" } };

export function ProfileForm({ crewId, initial }: { crewId: string; initial: Record<string, string> }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [point, setPoint] = useState<Record<string, unknown>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card className="flex max-w-2xl flex-col gap-3 p-5">
      {PROFILE_FIELDS.map((field) => (
        <Field key={field.key} label={field.label} hint={field.list ? "Separate with commas" : undefined}>
          {field.key === "baseTown" ? (
            <FieldInput
              field={BASE_TOWN}
              value={values.baseTown ?? ""}
              onChange={(value) => setValues((prev) => ({ ...prev, baseTown: String(value ?? "") }))}
              onPatch={({ lat, lng }) => setPoint({ lat, lng })}
            />
          ) : (
            <Input value={values[field.key] ?? ""} onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))} />
          )}
        </Field>
      ))}
      {message && <p className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}>{message.text}</p>}
      <Button
        className="self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const patch: Record<string, unknown> = {};
            for (const field of PROFILE_FIELDS) {
              const value = values[field.key] ?? "";
              if (value === (initial[field.key] ?? "")) continue;
              patch[field.key] = field.list ? value.split(",").map((item) => item.trim()).filter(Boolean) : field.number ? Number(value) || 0 : value || null;
            }
            if ("baseTown" in patch) Object.assign(patch, point);
            if (!Object.keys(patch).length) return setMessage({ ok: true, text: "Nothing changed." });
            const result = await updateRecord("crew", crewId, patch);
            setMessage(result.ok ? { ok: true, text: "Saved." } : { ok: false, text: result.error });
            router.refresh();
          })
        }
      >
        Save
      </Button>
    </Card>
  );
}
