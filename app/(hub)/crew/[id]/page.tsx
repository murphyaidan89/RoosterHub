import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";

import { Empty, List, ListRow, Panel, StatRow, StatTile } from "@/components/dashboard/parts";
import { StatusPill } from "@/components/data/pill";
import { TableBlock } from "@/components/data/table-block";
import { EditableTitle } from "@/components/page/editable-title";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Crew member" };

export default async function CrewMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const hub = await staffHub();
  const { id } = await params;
  const crew = await hub.load("crew");
  const member = crew.find((row) => row.id === id);
  if (!member) notFound();
  const names = await lookups(hub);
  const [rates, bookings, availability, invoices, shootDays] = await Promise.all([
    hub.load("crewRates"),
    hub.load("crewBookings"),
    hub.load("crewAvailability"),
    hub.load("freelancerInvoices"),
    hub.load("shootDays"),
  ]);
  const rate = rates.find((row) => row.crewId === id);
  const mine = bookings.filter((row) => row.crewId === id);
  const today = new Date().toISOString().slice(0, 10);
  const dayDate = (shootDayId: string) => shootDays.find((row) => row.id === shootDayId)?.date ?? "";
  const upcoming = mine.filter((row) => dayDate(row.shootDayId) >= today && row.status !== "released" && row.status !== "declined");

  return (
    <PageBody>
      <PageHeader
        crumbs={[{ label: "Crew & talent", href: "/crew" }]}
        title={<EditableTitle table="crew" id={member.id} field="name" value={member.name} canEdit={hub.isStaff} />}
        description={`${member.role} · based in ${member.baseTown} · travels up to ${member.travelRadiusMiles} miles`}
        actions={
          member.showreelUrl && (
            <Button asChild size="sm" variant="outline">
              <a href={member.showreelUrl} target="_blank" rel="noreferrer">
                Showreel <ExternalLink className="size-3" />
              </a>
            </Button>
          )
        }
      />
      <StatRow>
        <StatTile label="Jobs with us" value={mine.filter((row) => row.status === "confirmed").length} />
        <StatTile label="Upcoming" value={upcoming.length} />
        <StatTile label="Rating" value={member.rating ? `${member.rating}/5` : "—"} />
        {hub.isLeadership ? <StatTile label="Day rate" value={rate ? formatMoney(rate.dayRate.amountCents, rate.dayRate.currency) : "—"} hint="Leadership & Ops only" /> : <StatTile label="Docs" value={<StatusPill set="docsStatus" value={member.docsStatus} />} />}
      </StatRow>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Details">
          <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
            <dt className="text-muted-foreground">Roles</dt>
            <dd>{member.roles.join(", ")}</dd>
            <dt className="text-muted-foreground">Experience</dt>
            <dd>{member.experience.join(", ") || "—"}</dd>
            <dt className="text-muted-foreground">Kit</dt>
            <dd>{member.kit.join(", ") || "—"}</dd>
            <dt className="text-muted-foreground">Email</dt>
            <dd>{member.email ?? "—"}</dd>
            <dt className="text-muted-foreground">Phone</dt>
            <dd>{member.phone ?? "—"}</dd>
            <dt className="text-muted-foreground">Documents</dt>
            <dd>
              <StatusPill set="docsStatus" value={member.docsStatus} />
            </dd>
            <dt className="text-muted-foreground">Consent</dt>
            <dd>{member.gdprConsent ? "Agreed to us keeping their details" : "Not yet asked"}</dd>
            <dt className="text-muted-foreground">Portal access</dt>
            <dd>{member.userId ? `Yes${member.accessExpires ? `, until ${formatDate(member.accessExpires)}` : ""}` : "No login yet"}</dd>
          </dl>
        </Panel>
        <Panel title="Upcoming jobs and holds">
          <List>
            {upcoming.map((row) => (
              <ListRow key={row.id} title={names.projects[row.projectId]} meta={`${row.role} · ${names.shootDays[row.shootDayId] ?? ""}${row.backup ? " · backup date" : ""}`} aside={<StatusPill set="bookingStatus" value={row.status} />} />
            ))}
          </List>
          {upcoming.length === 0 && <Empty>Nothing booked.</Empty>}
        </Panel>
      </div>
      <section className="mt-6 flex flex-col gap-3">
        <h2 className="text-base font-semibold">Availability</h2>
        <TableBlock
          hub={hub}
          table="crewAvailability"
          tableKey={`availability:${id}`}
          rows={plain(availability.filter((row) => row.crewId === id && row.date >= today))}
          fields={inForm([f.date("date", "Date"), f.sel("status", "Status", "crewAvailability"), f.text("note", "Note")], ["date", "status", "note"], ["date"])}
          titleField="date"
          views={["calendar", "grid", "form"]}
          dateField="date"
          canCreate
          createLabel="Add date"
          createDefaults={{ crewId: id, status: "unavailable" }}
          compact
        />
      </section>
      {hub.isLeadership && (
        <section className="mt-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold">Invoices</h2>
          <TableBlock
            hub={hub}
            table="freelancerInvoices"
            tableKey={`fi:${id}`}
            rows={plain(invoices.filter((row) => row.crewId === id))}
            fields={[f.text("reference", "Reference"), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.money("amount", "Amount"), f.date("submitted", "Submitted"), f.sel("status", "Status", "freelancerInvoiceStatus"), f.date("paidOn", "Paid")]}
            titleField="reference"
            views={["grid"]}
            compact
          />
        </section>
      )}
    </PageBody>
  );
}
