"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Paperclip } from "lucide-react";

import { uploadProjectFile } from "@/app/actions/project-files";
import { Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";

const KINDS = [
  ["brief", "Brief"],
  ["reference", "Reference"],
  ["doc", "Document"],
  ["contract", "Contract"],
] as const;

const MAX_UPLOAD = 4 * 1024 * 1024;

/** Project page → Files & links: attach files (kept in the hub, copied to the Drive folder). */
export function AttachFiles({ projectId, toDrive }: { projectId: string; toDrive: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("doc");
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const upload = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    start(async () => {
      const notes: string[] = [];
      let failed = false;
      for (const [index, file] of files.entries()) {
        if (file.size > MAX_UPLOAD) {
          notes.push(`${file.name} is over 4 MB: put it straight into the Drive folder, or add a link.`);
          failed = true;
          continue;
        }
        setStatus({ ok: true, text: `Attaching ${index + 1} of ${files.length}: ${file.name}…` });
        const form = new FormData();
        form.set("projectId", projectId);
        form.set("kind", kind);
        form.set("file", file);
        form.set("drive", toDrive ? "1" : "0");
        const result = await uploadProjectFile(form).catch((caught: unknown) => ({ ok: false as const, error: caught instanceof Error ? caught.message : "Upload failed." }));
        if (result.ok) notes.push(result.message);
        else {
          notes.push(`${file.name}: ${result.error}`);
          failed = true;
        }
      }
      setStatus({ ok: !failed, text: notes.join(" ") });
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-1.5" data-testid="attach-project-files">
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Type of file" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="h-8 w-36">
          {KINDS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <label className={cn("inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted", pending && "pointer-events-none opacity-60")}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />} Attach files
          <input
            type="file"
            multiple
            className="sr-only"
            data-testid="attach-files"
            disabled={pending}
            onChange={(e) => {
              upload(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <span className="text-xs text-muted-foreground">Up to 4 MB each{toDrive ? "; renamed with the project code and saved in the Drive folder" : ""}.</span>
      </div>
      {status && (
        <p role="status" className={cn("text-xs", status.ok ? "text-muted-foreground" : "text-destructive")}>
          {status.text}
        </p>
      )}
    </div>
  );
}
