import type { Metadata } from "next";

import { List, ListRow, Panel } from "@/components/dashboard/parts";
import { StatusPill } from "@/components/data/pill";
import { BriefForm } from "@/components/portal/brief-form";
import { PortalPage } from "@/components/portal/portal-page";
import { formatDate } from "@/lib/dates";
import { anyHub } from "@/lib/hub";

export const metadata: Metadata = { title: "Submit a brief" };

export default async function Page() {
  const hub = await anyHub();
  const briefs = (await hub.load("briefs")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <PortalPage title="Submit a brief" description="Tell us what you need. We'll come back within two working days with ideas and an estimate.">
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <BriefForm />
        <Panel title="Your briefs">
          <List>
            {briefs.map((row) => (
              <ListRow key={row.id} title={row.title} meta={`Sent ${formatDate(row.createdAt)}`} aside={<StatusPill set="briefStatus" value={row.status} />} />
            ))}
          </List>
          {briefs.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        </Panel>
      </div>
    </PortalPage>
  );
}
