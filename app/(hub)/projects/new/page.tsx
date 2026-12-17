import type { Metadata } from "next";

import { PageBody, PageHeader } from "@/components/page/page-header";
import { driveStatus, driveStatusHint } from "@/integrations/google/drive";
import { loadDriveTemplate } from "@/lib/drive/project-files";
import { projectFolderName } from "@/lib/drive/template";
import { lookups, staffHub } from "@/lib/hub";
import { formatMoneyWhole } from "@/lib/money";
import { NewProjectForm } from "./new-project-form";

export const metadata: Metadata = { title: "New Project" };

export default async function NewProjectPage() {
  const hub = await staffHub();
  const names = await lookups(hub);
  const [locations, packages, prices, drive, template] = await Promise.all([
    hub.load("locations"),
    hub.load("packages"),
    hub.isLeadership ? hub.load("packagePrices") : Promise.resolve([]),
    driveStatus(hub.user),
    loadDriveTemplate(),
  ]);
  return (
    <PageBody>
      <PageHeader
        title="New Project"
        crumbs={[{ label: "Projects", href: "/projects" }]}
        description="Pick a template and package and the hub sets up the task plan, shoot days, deliverables, a first draft of the deck, the project code and its Google Drive folder."
      />
      <NewProjectForm
        clients={Object.entries(names.clients).map(([id, name]) => ({ id, name }))}
        people={Object.entries(names.people).map(([id, name]) => ({ id, name }))}
        locations={locations.map((row) => ({ id: row.id, name: row.name, address: row.address, lat: row.lat, lng: row.lng }))}
        packages={packages.map((row) => ({ template: row.template, tier: row.tier, name: row.name, positioning: row.positioning, shootDays: row.shootDays, deliverables: row.deliverables.reduce((sum, d) => sum + d.count, 0),
          items: row.deliverables,
          price: (() => {
            const price = prices.find((p) => p.packageId === row.id)?.price;
            return price ? formatMoneyWhole(price.amountCents, price.currency) : null;
          })(),
        }))}
        me={hub.user.id}
        canAddClient={hub.isLeadership}
        isLeadership={hub.isLeadership}
        drive={{
          status: drive,
          hint: driveStatusHint(drive),
          rootName: template.rootName,
          example: projectFolderName(template, { code: "M26-1234", name: "Client · Project name" }, "Client"),
          folders: template.folders.map((row) => row.path),
        }}
      />
    </PageBody>
  );
}
