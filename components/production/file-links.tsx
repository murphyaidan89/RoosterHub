import { FileDown, FileText } from "lucide-react";

import type { ProjectFile } from "@/lib/db/types";

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Files the hub made for a project (call sheet PDFs), each opening through /api/files. */
export function FileLinks({ files }: { files: ProjectFile[] }) {
  return (
    <ul className="flex flex-col gap-1.5" data-testid="project-files">
      {files.map((file) => {
        const pdf = file.contentType === "application/pdf";
        const Icon = pdf ? FileText : FileDown;
        return (
          <li key={file.id} className="flex flex-wrap items-center gap-2 text-sm">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <a href={`/api/files/${file.id}`} target={pdf ? "_blank" : undefined} rel="noreferrer" className="font-medium hover:underline">
              {file.label}
            </a>
            <span className="text-xs text-muted-foreground">
              {pdf ? "PDF" : "Word"} · {size(file.sizeBytes)}
            </span>
            {pdf && (
              <a href={`/api/files/${file.id}?download=1`} className="text-xs text-muted-foreground hover:text-foreground hover:underline">
                Download
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
