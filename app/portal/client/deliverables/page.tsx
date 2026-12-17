import type { Metadata } from "next";
import { Download } from "lucide-react";

import { Empty, Panel } from "@/components/dashboard/parts";
import { StatusPill } from "@/components/data/pill";
import { PortalPage } from "@/components/portal/portal-page";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { anyHub } from "@/lib/hub";
import { projectTitle } from "@/lib/projects/code";

export const metadata: Metadata = { title: "Deliverables" };

export default async function Page() {
  const hub = await anyHub();
  const [projects, deliverables] = await Promise.all([hub.load("projects"), hub.load("deliverables")]);
  const withDeliverables = projects.filter((project) => deliverables.some((row) => row.projectId === project.id));
  return (
    <PortalPage title="Deliverables" description="Every final file for every platform. Downloads appear once a cut is approved.">
      {withDeliverables.map((project) => (
        <Panel key={project.id} title={projectTitle(project)}>
          <ul className="flex flex-col divide-y">
            {deliverables
              .filter((row) => row.projectId === project.id)
              .sort((a, b) => a.due.localeCompare(b.due))
              .map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span>
                    <span className="font-medium">{row.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {row.platform} · {row.aspect} · {row.durationSec}s{row.captions ? " · captions" : ""} · due {formatDate(row.due)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <StatusPill set="deliverableStatus" value={row.status} />
                    {row.fileUrl && (row.status === "approved" || row.status === "delivered") && (
                      <Button asChild size="sm" variant="outline">
                        <a href={row.fileUrl} target="_blank" rel="noreferrer">
                          <Download className="size-3.5" /> Download
                        </a>
                      </Button>
                    )}
                  </span>
                </li>
              ))}
          </ul>
        </Panel>
      ))}
      {withDeliverables.length === 0 && <Empty>No deliverables yet.</Empty>}
    </PortalPage>
  );
}
