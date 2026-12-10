"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { submitBrief } from "@/app/actions/portal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const FIELDS: { key: string; label: string; hint?: string; long?: boolean }[] = [
  { key: "title", label: "What's it for?", hint: "e.g. Spring open day highlights" },
  { key: "objective", label: "What should it achieve?", long: true },
  { key: "keyMessages", label: "Key messages", long: true },
  { key: "audience", label: "Who is it for?", long: true },
  { key: "mustHaves", label: "Must-haves (people, places, moments)", long: true },
  { key: "platforms", label: "Platforms", hint: "Instagram, TikTok, YouTube…" },
  { key: "toneWords", label: "Three words for the tone", hint: "warm, premium, playful" },
  { key: "references", label: "Links to films you like", hint: "One per line", long: true },
];

export function BriefForm() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card className="flex max-w-2xl flex-col gap-4 p-6">
      {FIELDS.map((field) => (
        <Field key={field.key} label={field.label}>
          {field.long ? (
            <Textarea rows={3} value={values[field.key] ?? ""} placeholder={field.hint} onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))} />
          ) : (
            <Input value={values[field.key] ?? ""} placeholder={field.hint} onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))} />
          )}
        </Field>
      ))}
      <Field label="Budget range">
        <Select value={values.budgetRange ?? ""} onChange={(e) => setValues((prev) => ({ ...prev, budgetRange: e.target.value }))}>
          <option value="">Not sure yet</option>
          <option>Under €5,000</option>
          <option>€5,000 to €10,000</option>
          <option>€10,000 to €25,000</option>
          <option>Over €25,000</option>
        </Select>
      </Field>
      {result && <p className={result.ok ? "text-sm text-success" : "text-sm text-destructive"}>{result.text}</p>}
      <Button
        className="self-start"
        disabled={pending}
        data-testid="submit-brief"
        onClick={() =>
          start(async () => {
            const outcome = await submitBrief({
              title: values.title ?? "",
              objective: values.objective ?? "",
              keyMessages: values.keyMessages ?? "",
              audience: values.audience ?? "",
              mustHaves: values.mustHaves ?? "",
              platforms: values.platforms ?? "",
              toneWords: values.toneWords ?? "",
              references: values.references ?? "",
              budgetRange: values.budgetRange || null,
            });
            setResult(outcome.ok ? { ok: true, text: outcome.message } : { ok: false, text: outcome.error });
            if (outcome.ok) {
              setValues({});
              router.refresh();
            }
          })
        }
      >
        {pending && <Loader2 className="size-4 animate-spin" />} Send brief
      </Button>
    </Card>
  );
}
