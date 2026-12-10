import type { Metadata } from "next";

import { TableBlock } from "@/components/data/table-block";
import { PortalPage } from "@/components/portal/portal-page";
import { isoInDays } from "@/lib/dates";
import { f, inForm } from "@/lib/fields";
import { anyHub, plain } from "@/lib/hub";
import { crewContext } from "@/lib/portal";

export const metadata: Metadata = { title: "Availability" };

export default async function Page() {
  const hub = await anyHub();
  const { me } = await crewContext(hub);
  const rows = (await hub.load("crewAvailability")).filter((row) => row.date >= isoInDays(-7));
  return (
    <PortalPage title="Availability" description="Mark the days you can't work so producers don't pencil you in. Days you haven't marked count as available.">
      <TableBlock
        hub={hub}
        table="crewAvailability"
        tableKey="availability:mine"
        rows={plain(rows)}
        fields={inForm([f.date("date", "Date"), f.sel("status", "Status", "crewAvailability"), f.text("note", "Note")], ["date", "status", "note"], ["date"])}
        titleField="date"
        views={["calendar", "grid", "form"]}
        dateField="date"
        canEdit
        canCreate={Boolean(me)}
        createLabel="Add a date"
        createDefaults={{ crewId: me?.id, status: "unavailable" }}
      />
    </PortalPage>
  );
}
