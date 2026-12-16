import type { Metadata } from "next";

import { PageBody, PageHeader } from "@/components/page/page-header";
import { lookups, staffHub } from "@/lib/hub";
import { NewProjectForm } from "./new-project-form";

export const metadata: Metadata = { title: "New Project" };

export default async function NewProjectPage() {
  const hub = await staffHub();
  const names = await lookups(hub);
  const [locations, packages] = await Promise.all([hub.load("locations"), hub.load("packages")]);
  return (
    <PageBody>
      <PageHeader
        title="New Project"
        crumbs={[{ label: "Projects", href: "/projects" }]}
        description="Pick a template and package and the hub sets up the task plan, shoot days, deliverables and a first draft of the deck."
      />
      <NewProjectForm
        clients={Object.entries(names.clients).map(([id, name]) => ({ id, name }))}
        people={Object.entries(names.people).map(([id, name]) => ({ id, name }))}
        locations={locations.map((row) => ({ id: row.id, name: row.name, address: row.address, lat: row.lat, lng: row.lng }))}
        packages={packages.map((row) => ({ template: row.template, tier: row.tier, name: row.name, positioning: row.positioning, shootDays: row.shootDays, deliverables: row.deliverables.reduce((sum, d) => sum + d.count, 0) }))}
        me={hub.user.id}
        canAddClient={hub.isLeadership}
      />
    </PageBody>
  );
}
