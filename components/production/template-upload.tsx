"use client";

import { useActionState } from "react";
import { Loader2, Upload } from "lucide-react";

import { uploadCallSheetTemplate } from "@/app/actions/call-sheets";
import { Button } from "@/components/ui/button";
import { Checkbox, Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

/** Upload a Word call sheet template (Production → Call sheets). */
export function TemplateUpload({ hasTemplates }: { hasTemplates: boolean }) {
  const [result, action, pending] = useActionState(uploadCallSheetTemplate, null);
  return (
    <form action={action} className="flex flex-col gap-3" data-testid="template-upload">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Word file (.docx)" htmlFor="template-file" hint="In Google Docs: File → Download → Microsoft Word.">
          <Input id="template-file" name="file" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required />
        </Field>
        <Field label="Name" htmlFor="template-name" hint="Optional, e.g. Maverick call sheet 2027.">
          <Input id="template-name" name="name" maxLength={80} placeholder="Uses the file name if empty" />
        </Field>
      </div>
      {hasTemplates && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="makeDefault" defaultChecked /> Use it for new call sheets
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Upload />} Upload template
        </Button>
        {result && (
          <p role="status" className={result.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
            {result.ok ? result.message : result.error}
          </p>
        )}
      </div>
    </form>
  );
}
