import type { Metadata } from "next";
import Link from "next/link";
import { Scale } from "lucide-react";

import { TableBlock } from "@/components/data/table-block";
import { CallSheetTemplates } from "@/components/production/call-sheet-templates";
import { outboxStatus } from "@/integrations/google/outbox";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { shootDayFields } from "@/lib/field-sets";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { checkDays, needsAttention } from "@/lib/working-time";

export const metadata: Metadata = { title: "Production" };

export default async function ProductionPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "shoots" } = await searchParams;
  const names = await lookups(hub);
  const [shootDays, briefs, locations, sheets, checks, equipment, offloads, incidents] = await Promise.all([
    hub.load("shootDays"),
    hub.load("briefs"),
    hub.load("locations"),
    hub.load("callSheets"),
    hub.load("weatherChecks"),
    hub.load("equipment"),
    hub.load("offloadLogs"),
    hub.load("incidents"),
  ]);
  // null until the call sheet patch has run on the database.
  const [templates, google] = tab === "callsheets" ? await Promise.all([hub.load("callSheetTemplates").catch(() => null), outboxStatus(hub.user)]) : [[], { status: "sample" as const, canConvert: false }];
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = shootDays.filter((row) => row.date >= today);
  // Working time warnings for upcoming days (guidance only; saving is never blocked).
  const timeIssues =
    tab === "shoots"
      ? await hub.load("crewBookings").then((bookings) => {
          const checks = checkDays(upcoming, { allDays: shootDays, locations, bookings, crewNames: names.crew });
          return upcoming
            .filter((row) => needsAttention(checks.get(row.id)!))
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((row) => ({ id: row.id, label: names.shootDays[row.id] ?? row.location, first: checks.get(row.id)!.findings[0].title }));
        })
      : [];

  return (
    <PageBody wide>
      <PageHeader title="Production" description="Briefs, shoot days, weather and backup dates, call sheets, kit and the offload log.">
        <Tabs
          base="/production"
          active={tab}
          tabs={[
            { id: "shoots", label: "Shoot days", count: upcoming.length },
            { id: "briefs", label: "Briefs", count: briefs.filter((row) => row.status === "new").length },
            { id: "callsheets", label: "Call sheets" },
            { id: "weather", label: "Weather checks" },
            { id: "locations", label: "Locations" },
            { id: "kit", label: "Kit" },
            { id: "safety", label: "Offloads & incidents" },
          ]}
        />
      </PageHeader>

      {tab === "shoots" && timeIssues.length > 0 && (
        <div className="mb-4 flex flex-col gap-1.5 rounded-md border border-warning/40 bg-highlight-soft px-3 py-2 text-sm" data-testid="working-time-summary">
          <span className="flex items-center gap-2 font-medium">
            <Scale className="size-4 shrink-0" />
            {timeIssues.length} upcoming shoot day{timeIssues.length === 1 ? "" : "s"} may break working time rules for {timeIssues.length === 1 ? "its" : "their"} location. Guidance, not legal advice.
          </span>
          <ul className="flex flex-col gap-0.5 pl-6">
            {timeIssues.slice(0, 6).map((row) => (
              <li key={row.id}>
                <Link href={`/production/${row.id}#working-time`} className="underline">
                  {row.label}
                </Link>
                : {row.first.charAt(0).toLowerCase() + row.first.slice(1)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "shoots" && (
        <TableBlock
          hub={hub}
          table="shootDays"
          tableKey="shootDays"
          rows={plain(shootDays)}
          fields={shootDayFields(names)}
          titleField="location"
          views={["calendar", "grid", "kanban", "gantt"]}
          kanbanField="callSheet"
          dateField="date"
          ganttSubField="projectId"
          href="/production/{id}"
          presets={[
            { name: "Timeline by project", config: { view: "gantt", groupBy: "projectId" } },
            { name: "Upcoming", config: { view: "grid", sort: { key: "date", dir: "asc" } } },
            { name: "Weather to watch", config: { view: "grid", filters: { weatherRisk: "poor" } } },
            { name: "Call sheets not sent", config: { view: "grid", filters: { callSheet: "draft" } } },
          ]}
        />
      )}

      {tab === "briefs" && (
        <TableBlock
          hub={hub}
          table="briefs"
          tableKey="briefs"
          rows={plain(briefs)}
          fields={inForm(
            [
              f.text("title", "Brief", { width: "18rem" }),
              f.ref("clientId", "Client", names.clients),
              f.ref("projectId", "Project", names.projects, "/projects/{id}"),
              f.sel("status", "Status", "briefStatus"),
              f.long("objective", "Objective"),
              f.long("keyMessages", "Key messages"),
              f.long("audience", "Audience"),
              f.long("mustHaves", "Must-haves"),
              f.tags("platforms", "Platforms"),
              f.tags("toneWords", "Tone"),
              f.tags("references", "References", { hidden: true }),
              f.text("budgetRange", "Budget range", { hidden: true }),
            ],
            ["title", "clientId", "projectId", "objective", "keyMessages", "audience", "mustHaves", "platforms", "toneWords"],
            ["title", "objective"],
          )}
          titleField="title"
          views={["grid", "kanban", "form"]}
          kanbanField="status"
          canCreate
          createLabel="New brief"
          createDefaults={{ status: "new", references: [], submittedBy: hub.user.id }}
          clientComments
        />
      )}

      {tab === "callsheets" && (
        <div className="flex flex-col gap-6">
        <CallSheetTemplates templates={templates ?? []} tableReady={templates !== null} googlePdf={google.status === "ready" && !google.canConvert ? "reconnect" : google.status} />
        <TableBlock
          hub={hub}
          table="callSheets"
          tableKey="callSheets"
          rows={plain(sheets)}
          fields={[
            f.ref("shootDayId", "Shoot day", names.shootDays, "/production/{id}", { width: "18rem", editable: false }),
            f.ref("projectId", "Project", names.projects, "/projects/{id}", { editable: false }),
            f.num("version", "Version", { editable: false }),
            f.sel("status", "Status", "callSheet", { editable: false }),
            f.datetime("sentAt", "Sent"),
            f.num("recipients", "Recipients", { editable: false }),
            f.text("notes", "Notes"),
          ]}
          titleField="shootDayId"
          views={["grid"]}
          emptyText="Draft a call sheet from a shoot day."
        />
        </div>
      )}

      {tab === "weather" && (
        <TableBlock
          hub={hub}
          table="weatherChecks"
          tableKey="weatherChecks"
          rows={plain(checks.sort((a, b) => b.checkedAt.localeCompare(a.checkedAt)))}
          fields={[
            f.ref("shootDayId", "Shoot day", names.shootDays, "/production/{id}", { width: "18rem", editable: false }),
            f.datetime("checkedAt", "Checked"),
            f.text("window", "Window", { editable: false }),
            f.text("summary", "Forecast", { editable: false }),
            f.num("rainPct", "Rain %", { editable: false }),
            f.num("windMph", "Wind mph", { editable: false }),
            f.bool("breached", "Over limits", { editable: false }),
            f.text("recommendation", "Recommendation", { editable: false }),
            f.text("action", "Action", { editable: false }),
          ]}
          titleField="summary"
          views={["grid"]}
        />
      )}

      {tab === "locations" && (
        <TableBlock
          hub={hub}
          table="locations"
          tableKey="locations"
          rows={plain(locations)}
          fields={inForm(
            [
              f.text("name", "Location", { width: "16rem" }),
              f.sel("kind", "Kind", "locationKind"),
              f.place("address", "Address", { lat: "lat", lng: "lng" }),
              f.text("contactName", "Contact"),
              f.text("contactPhone", "Phone"),
              f.text("parking", "Parking", { hidden: true }),
              f.text("reportTo", "Report to", { hidden: true }),
              f.long("rules", "Rules"),
              f.bool("permitNeeded", "Permit needed"),
              f.text("what3words", "what3words", { hidden: true }),
              f.text("nearestAe", "Nearest A&E", { hidden: true }),
              f.num("lat", "Latitude", { hidden: true }),
              f.num("lng", "Longitude", { hidden: true }),
              f.long("notes", "Notes"),
            ],
            ["address", "name", "kind", "contactName", "contactPhone", "parking", "reportTo", "nearestAe"],
            ["name", "address"],
          )}
          titleField="name"
          views={["grid", "gallery", "form"]}
          galleryFields={["address", "contactName", "parking"]}
          canCreate
          createLabel="Add location"
          createDefaults={{ kind: "venue", permitNeeded: false, lat: 0, lng: 0 }}
        />
      )}

      {tab === "kit" && (
        <TableBlock
          hub={hub}
          table="equipment"
          tableKey="equipment"
          rows={plain(equipment)}
          fields={inForm(
            [f.text("name", "Kit", { width: "16rem" }), f.sel("category", "Category", "equipmentCategory"), f.bool("owned", "We own it"), f.text("serial", "Serial"), f.sel("status", "Status", "equipmentStatus")],
            ["name", "category", "owned", "serial", "status"],
            ["name", "category"],
          )}
          titleField="name"
          views={["grid", "kanban", "form"]}
          kanbanField="status"
          canCreate
          createLabel="Add kit"
          createDefaults={{ owned: true, status: "available" }}
          presets={[{ name: "By category", config: { groupBy: "category" } }]}
        />
      )}

      {tab === "safety" && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Offload log</h2>
            <TableBlock
              hub={hub}
              table="offloadLogs"
              tableKey="offloadLogs"
              rows={plain(offloads)}
              fields={[
                f.ref("shootDayId", "Shoot day", names.shootDays, "/production/{id}", { editable: false }),
                f.text("card", "Card"),
                f.text("camera", "Camera"),
                f.tags("drives", "Drives"),
                f.num("verifiedCopies", "Verified copies"),
                f.bool("checksumVerified", "Checksum"),
                f.bool("cleared", "Card cleared"),
                f.text("byName", "By"),
              ]}
              titleField="card"
              views={["grid"]}
            />
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Incidents</h2>
            <TableBlock
              hub={hub}
              table="incidents"
              tableKey="incidents"
              rows={plain(incidents)}
              fields={[
                f.ref("shootDayId", "Shoot day", names.shootDays, "/production/{id}", { editable: false }),
                f.sel("kind", "Kind", "incidentKind"),
                f.text("description", "What happened", { width: "22rem" }),
                f.text("followUp", "Follow-up"),
                f.bool("closed", "Closed"),
                f.text("reportedBy", "Reported by"),
              ]}
              titleField="description"
              views={["grid"]}
            />
          </section>
        </div>
      )}
    </PageBody>
  );
}
