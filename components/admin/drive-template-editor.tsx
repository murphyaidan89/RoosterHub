"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Folder, Loader2, Plus, RotateCcw, X } from "lucide-react";

import { saveDriveTemplate } from "@/app/actions/project-files";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_DRIVE_TEMPLATE,
  FILE_KIND_LABELS,
  FILE_KINDS,
  fillPattern,
  normaliseFolders,
  type DriveTemplate,
  type FileKind,
} from "@/lib/drive/template";
import { cn } from "@/lib/utils";

const EXAMPLE = { code: "M26-4821", client: "Kilbrannagh Golf Club", project: "Summer membership film", year: "2027" };

/**
 * Settings → Workspace: how every project's Google Drive folder is laid out
 * and how attached files are named. Leadership edits; everyone else sees it.
 */
export function DriveTemplateEditor({ initial, canEdit }: { initial: DriveTemplate; canEdit: boolean }) {
  const router = useRouter();
  const [template, setTemplate] = useState<DriveTemplate>(initial);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (patch: Partial<DriveTemplate>) => setTemplate((prev) => ({ ...prev, ...patch }));
  const setFolder = (index: number, patch: Partial<DriveTemplate["folders"][number]>) =>
    set({ folders: template.folders.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  const move = (index: number, by: number) => {
    const next = [...template.folders];
    const [row] = next.splice(index, 1);
    next.splice(Math.max(0, Math.min(next.length, index + by)), 0, row);
    set({ folders: next });
  };
  const toggleHolds = (index: number, kind: FileKind) => {
    const row = template.folders[index];
    // A kind of file goes in one folder only: ticking it here unticks it elsewhere.
    const holding = row.holds.includes(kind);
    set({
      folders: template.folders.map((folder, i) =>
        i === index ? { ...folder, holds: holding ? folder.holds.filter((k) => k !== kind) : [...folder.holds, kind] } : { ...folder, holds: holding ? folder.holds : folder.holds.filter((k) => k !== kind) },
      ),
    });
  };

  const preview = normaliseFolders(template.folders.filter((row) => row.path.trim()));
  const folderExample = fillPattern(template.folderName, EXAMPLE) || "Project folder";
  const fileExample = `${fillPattern(template.fileName, { ...EXAMPLE, type: "Brief", name: "Client brief", date: "17-12-2026" }) || "Client brief"}.pdf`;

  const save = () =>
    start(async () => {
      const outcome = await saveDriveTemplate(template);
      setResult(outcome.ok ? { ok: true, text: outcome.message } : { ok: false, text: outcome.error });
      if (outcome.ok) router.refresh();
    });

  return (
    <div className="flex flex-col gap-4 text-sm" data-testid="drive-template">
      <p className="text-muted-foreground">
        When a project is made, the hub makes its folder in Google Drive with this layout, and every file attached to the project is renamed with this pattern and put in its folder.
        Use <code className="rounded bg-muted px-1">{"{code}"}</code>, <code className="rounded bg-muted px-1">{"{client}"}</code>, <code className="rounded bg-muted px-1">{"{project}"}</code> and{" "}
        <code className="rounded bg-muted px-1">{"{year}"}</code>; file names can also use <code className="rounded bg-muted px-1">{"{type}"}</code>, <code className="rounded bg-muted px-1">{"{name}"}</code> and{" "}
        <code className="rounded bg-muted px-1">{"{date}"}</code>.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Main folder in Drive" hint="Holds every project folder.">
          <Input value={template.rootName} disabled={!canEdit} onChange={(e) => set({ rootName: e.target.value })} />
        </Field>
        <Field label="Project folder name" hint={folderExample}>
          <Input value={template.folderName} disabled={!canEdit} onChange={(e) => set({ folderName: e.target.value })} data-testid="drive-folder-pattern" />
        </Field>
        <Field label="File names" hint={fileExample}>
          <Input value={template.fileName} disabled={!canEdit} onChange={(e) => set({ fileName: e.target.value })} />
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <p className="font-medium">Folders inside each project folder</p>
        <p className="text-xs text-muted-foreground">A slash puts a folder inside another (“02 Pre-production/Call sheets”). Tick which attached files go where; anything else goes with Documents.</p>
        {template.folders.map((row, index) => (
          <div key={index} className="flex flex-col gap-1.5 rounded-md border p-2 sm:flex-row sm:items-center">
            <Input
              aria-label={`Folder ${index + 1}`}
              value={row.path}
              disabled={!canEdit}
              onChange={(e) => setFolder(index, { path: e.target.value })}
              className="sm:max-w-xs"
            />
            <div className="flex flex-1 flex-wrap gap-1">
              {FILE_KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => toggleHolds(index, kind)}
                  aria-pressed={row.holds.includes(kind)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-xs",
                    row.holds.includes(kind) ? "border-highlight bg-highlight-soft text-foreground" : "text-muted-foreground hover:text-foreground",
                    !canEdit && "cursor-default",
                  )}
                >
                  {FILE_KIND_LABELS[kind]}
                </button>
              ))}
            </div>
            {canEdit && (
              <div className="flex gap-0.5">
                <Button type="button" variant="ghost" size="icon" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                  <ArrowUp className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Move down" disabled={index === template.folders.length - 1} onClick={() => move(index, 1)}>
                  <ArrowDown className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${row.path || "folder"}`} onClick={() => set({ folders: template.folders.filter((_, i) => i !== index) })}>
                  <X className="size-4" />
                </Button>
              </div>
            )}
          </div>
        ))}
        {canEdit && (
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => set({ folders: [...template.folders, { path: "", holds: [] }] })}>
            <Plus className="size-4" /> Add a folder
          </Button>
        )}
      </div>

      <div className="rounded-md border bg-muted/30 p-3" data-testid="drive-template-preview">
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">How it looks in Drive</p>
        <p className="flex items-center gap-1.5 font-medium">
          <Folder className="size-4" /> {template.rootName || "Main folder"}
        </p>
        <p className="ml-5 flex items-center gap-1.5">
          <Folder className="size-4" /> {folderExample}
        </p>
        {preview.map((row) => (
          <p key={row.path} className="flex items-center gap-1.5 text-muted-foreground" style={{ marginLeft: `${2.5 + (row.path.split("/").length - 1) * 1.25}rem` }}>
            <Folder className="size-3.5" /> {row.path.split("/").pop()}
            {row.holds.length > 0 && <span className="text-xs">({row.holds.map((kind) => FILE_KIND_LABELS[kind].toLowerCase()).join(", ")})</span>}
          </p>
        ))}
      </div>

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={pending} data-testid="save-drive-template">
            {pending && <Loader2 className="size-4 animate-spin" />} Save folder template
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setTemplate(DEFAULT_DRIVE_TEMPLATE)}>
            <RotateCcw className="size-4" /> Back to the standard layout
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Only Leadership & Ops can change the folder template.</p>
      )}
      {result && (
        <p role="status" className={cn("text-xs", result.ok ? "text-muted-foreground" : "text-destructive")}>
          {result.text}
        </p>
      )}
    </div>
  );
}
