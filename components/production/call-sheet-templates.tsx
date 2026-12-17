import { Download } from "lucide-react";

import { removeCallSheetTemplate, setDefaultCallSheetTemplate, switchToBuiltInLayout } from "@/app/actions/call-sheets";
import { Panel, Pill } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import type { CallSheetTemplate } from "@/lib/db/types";
import { formatDate } from "@/lib/dates";
import { FIELD_GUIDE, LOOP_GUIDE } from "@/lib/production/call-sheet-template";
import { TemplateUpload } from "./template-upload";

/**
 * Production → Call sheets: the team's own Word template. The hub fills it
 * for every shoot day, the AI writes any extra fields, and it becomes the
 * PDF that goes on the project and the crew email.
 */
export function CallSheetTemplates({ templates, googlePdf, tableReady }: { templates: CallSheetTemplate[]; googlePdf: "ready" | "reconnect" | "connect" | "sample"; tableReady: boolean }) {
  const active = templates.find((row) => row.isDefault);
  return (
    <Panel
      title="Call sheet template"
      description={active ? `New call sheets use "${active.name}".` : "New call sheets use the hub's own layout. Upload your own Word template to use your layout and style."}
      testId="call-sheet-templates"
    >
      <div className="flex flex-col gap-5">
        {!tableReady && (
          <p className="rounded-md bg-highlight-soft px-3 py-2 text-sm">
            The database needs the call sheet patch before templates can be saved: Supabase → SQL Editor → paste guides/supabase-patch-call-sheets.sql → Run.
          </p>
        )}
        {active && googlePdf !== "ready" && (
          <p className="rounded-md bg-info-soft px-3 py-2 text-sm">
            {googlePdf === "sample"
              ? "Google isn't set up in this hub, so the PDF uses the hub's layout and your filled template is saved as a Word file alongside it."
              : googlePdf === "connect"
                ? "To turn your template into a PDF, connect Google in Settings → Integrations (the hub uses Google Drive to convert it). Until then the filled Word file is saved alongside the hub's PDF."
                : "To turn your template into a PDF, go to Settings → Integrations and press Reconnect Google, ticking every box. Until then the filled Word file is saved alongside the hub's PDF."}
          </p>
        )}

        {templates.length > 0 && (
          <ul className="divide-y rounded-md border">
            {templates.map((template) => (
              <li key={template.id} className="flex flex-wrap items-start justify-between gap-3 px-3 py-3 text-sm">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{template.name}</span>
                    {template.isDefault && <Pill tone="good">In use</Pill>}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {template.fileName} · uploaded {formatDate(template.createdAt.slice(0, 10))} · {template.fields.length ? `${template.fields.length} placeholders` : "no placeholders found"}
                  </span>
                  {template.fields.length > 0 && <span className="text-xs text-muted-foreground">{template.fields.join(", ")}</span>}
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <a href={`/api/files/${template.id}?type=template`} className="inline-flex h-8 items-center gap-1 rounded-md border px-3 text-xs font-medium hover:bg-muted">
                    <Download className="size-3.5" /> Download
                  </a>
                  {!template.isDefault && <ActionButton action={setDefaultCallSheetTemplate.bind(null, template.id)} label="Use this one" />}
                  <ActionButton action={removeCallSheetTemplate.bind(null, template.id)} label="Remove" variant="ghost" confirm={`Remove the "${template.name}" template?`} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {active && <ActionButton action={switchToBuiltInLayout} label="Use the hub's own layout instead" variant="ghost" className="self-start" />}

        <TemplateUpload hasTemplates={templates.length > 0} />

        <details className="rounded-md border bg-muted/30 p-3 text-sm">
          <summary className="cursor-pointer font-medium">How to make a template</summary>
          <div className="mt-3 flex flex-col gap-3">
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Start from your own call sheet in Word or Google Docs, or{" "}
                <a href="/templates/maverick-call-sheet-template.docx" className="underline">
                  download the Maverick call sheet template
                </a>
                .
              </li>
              <li>Where a detail should go, type its placeholder in double curly brackets, e.g. {"{{Call time}}"}. Keep your own fonts, logo, colours and layout.</li>
              <li>Any placeholder not in the list, such as {"{{Dress code}}"} or {"{{Catering}}"}, is written by the AI from the shoot&apos;s details.</li>
              <li>Save it as Word (.docx) and upload it here.</li>
            </ol>
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {FIELD_GUIDE.map((field) => (
                <div key={field.tag} className="flex gap-2">
                  <code className="shrink-0 text-xs">{`{{${field.tag}}}`}</code>
                  <span className="text-xs text-muted-foreground">{field.fills}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              For a table with one row per person, put the row between loop markers: {LOOP_GUIDE.map((loop) => `{{#${loop.loop}}} ${loop.fields.map((x) => `{{${x}}}`).join(" ")} {{/${loop.loop}}}`).join(" · ")}. Put the opening marker in the first cell and the closing one in the last cell of the same row.
            </p>
          </div>
        </details>
      </div>
    </Panel>
  );
}
