import { FileDown, FileText } from "lucide-react";

import { RELEASE_KINDS, RELEASES } from "@/lib/production/release-forms";

/**
 * Download links for the talent and location releases. Given a project or
 * shoot day, the Word file comes filled in with its details; otherwise it's
 * the blank form, with a printable PDF alongside.
 */
export function ReleaseDownloads({ projectId, shootDayId }: { projectId?: string; shootDayId?: string }) {
  const query = shootDayId ? `?shootDay=${encodeURIComponent(shootDayId)}` : projectId ? `?project=${encodeURIComponent(projectId)}` : "";
  const prefilled = query !== "";
  return (
    <div className="flex flex-col gap-3" data-testid="release-downloads">
      <ul className="flex flex-col gap-2.5">
        {RELEASE_KINDS.map((kind) => (
          <li key={kind} className="flex flex-col gap-0.5 text-sm">
            <span className="flex flex-wrap items-center gap-2">
              <FileDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <a href={`/api/templates/release/${kind}${query}`} className="font-medium hover:underline" download>
                {RELEASES[kind].title}
              </a>
              <span className="text-xs text-muted-foreground">Word{prefilled ? ", filled in for this shoot" : ""}</span>
              {!prefilled && (
                <a
                  href={`/templates/${RELEASES[kind].file}.pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  <FileText className="size-3.5" aria-hidden />
                  PDF to print
                </a>
              )}
            </span>
            <span className="pl-6 text-xs text-muted-foreground">{RELEASES[kind].description}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Generic templates for Ireland and the EU, drafted with AI. They aren&apos;t legal advice: have the solicitor approve the wording before first use.
      </p>
    </div>
  );
}
