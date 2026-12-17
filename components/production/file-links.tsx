import { ExternalLink, FileDown, FileText } from "lucide-react";

import type { ProjectFile } from "@/lib/db/types";

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const KIND_LABELS: Partial<Record<ProjectFile["kind"], string>> = {
  brief: "Brief",
  reference: "Reference",
  doc: "Document",
  contract: "Contract",
  deck: "Deck",
  other: "File",
};

function typeOf(file: ProjectFile): string {
  if (file.contentType === "application/pdf") return "PDF";
  if (file.contentType.includes("wordprocessingml") || file.contentType === "application/msword") return "Word";
  if (file.contentType.startsWith("image/")) return "Image";
  if (file.contentType.includes("presentation")) return "Slides";
  if (file.contentType.includes("spreadsheet") || file.contentType === "text/csv") return "Spreadsheet";
  return file.fileName.split(".").pop()?.toUpperCase() ?? "File";
}

/** Files on a project (attachments and call sheet PDFs): open from the hub, and from Drive when there's a copy there. */
export function FileLinks({ files, showKind = false }: { files: ProjectFile[]; showKind?: boolean }) {
  return (
    <ul className="flex flex-col gap-1.5" data-testid="project-files">
      {files.map((file) => {
        const pdf = file.contentType === "application/pdf";
        const Icon = pdf ? FileText : FileDown;
        const inHub = Boolean(file.filePath);
        const opens = inHub ? `/api/files/${file.id}` : (file.driveUrl ?? "#");
        return (
          <li key={file.id} className="flex flex-wrap items-center gap-2 text-sm">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <a href={opens} target={pdf || !inHub ? "_blank" : undefined} rel="noreferrer" className="font-medium hover:underline" title={file.fileName}>
              {file.label}
            </a>
            <span className="text-xs text-muted-foreground">
              {showKind && KIND_LABELS[file.kind] ? `${KIND_LABELS[file.kind]} · ` : ""}
              {typeOf(file)} · {size(file.sizeBytes)}
            </span>
            {pdf && inHub && (
              <a href={`/api/files/${file.id}?download=1`} className="text-xs text-muted-foreground hover:text-foreground hover:underline">
                Download
              </a>
            )}
            {file.driveUrl && (
              <a href={file.driveUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
                In Drive <ExternalLink className="size-3" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
