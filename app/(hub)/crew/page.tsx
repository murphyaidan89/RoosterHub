import type { Metadata } from "next";

import { CrewMap } from "@/components/crew/crew-map";
import { CrewSearch } from "@/components/crew/crew-search";
import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { loadSearches } from "@/lib/crew/searches";
import { bookingFields } from "@/lib/field-sets";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";

export const metadata: Metadata = { title: "Crew & talent" };

export default async function CrewPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "database" } = await searchParams;
  const names = await lookups(hub);
  const [crew, rates, availability, bookings, suppliers, contacts] = await Promise.all([
    hub.load("crew"),
    hub.load("crewRates"),
    hub.load("crewAvailability"),
    hub.load("crewBookings"),
    hub.load("suppliers"),
    hub.load("contacts"),
  ]);
  const rateFor = new Map(rates.map((row) => [row.crewId, row.dayRate]));
  const crewRows = crew.map((row) => ({ ...row, dayRate: rateFor.get(row.id) ?? null }));
  const today = new Date().toISOString().slice(0, 10);
  const holds = bookings.filter((row) => row.status === "pencil");

  const crewFields = inForm(
    [
      f.text("name", "Name", { width: "13rem" }),
      f.text("role", "Main role"),
      f.tags("roles", "Roles", { hidden: true }),
      f.place("baseTown", "Based in", { lat: "lat", lng: "lng", text: "name" }),
      f.num("travelRadiusMiles", "Travels (miles)", { hidden: true }),
      ...(hub.isLeadership ? [f.money("dayRate", "Day rate", { editable: false })] : []),
      f.num("rating", "Rating"),
      f.sel("docsStatus", "Docs", "docsStatus"),
      f.tags("experience", "Experience"),
      f.text("email", "Email", { hidden: true }),
      f.text("phone", "Phone", { hidden: true }),
      f.tags("kit", "Kit", { hidden: true }),
      f.url("showreelUrl", "Showreel"),
      f.text("source", "Source", { hidden: true }),
      f.bool("gdprConsent", "Consent to keep details", { hidden: true }),
      f.date("accessExpires", "Portal access until", { hidden: true }),
    ],
    ["name", "role", "roles", "baseTown", "travelRadiusMiles", "email", "phone", "experience", "kit", "showreelUrl"],
    ["name", "role", "baseTown"],
  );

  /** Crew pins (no rates) and shoot locations with their upcoming shoot days. */
  async function crewMap() {
    const [locations, shootDays] = await Promise.all([hub.load("locations"), hub.load("shootDays")]);
    const real = (row: { lat: number; lng: number }) => row.lat !== 0 || row.lng !== 0;
    const shoots = new Map<string, string[]>();
    for (const day of shootDays.filter((row) => row.locationId && row.date >= today).sort((a, b) => a.date.localeCompare(b.date))) {
      const label = `${names.projects[day.projectId] ?? "Shoot"} · ${day.date.split("-").reverse().join("/")}`;
      shoots.set(day.locationId!, [...(shoots.get(day.locationId!) ?? []), label]);
    }
    return (
      <CrewMap
        crew={crew.filter(real).map((row) => ({ id: row.id, name: row.name, role: row.role, roles: row.roles, baseTown: row.baseTown, lat: row.lat, lng: row.lng, travelRadiusMiles: row.travelRadiusMiles }))}
        locations={locations
          .filter(real)
          .map((row) => ({ id: row.id, name: row.name, address: row.address, lat: row.lat, lng: row.lng, shoots: shoots.get(row.id) ?? [] }))
          .sort((a, b) => b.shoots.length - a.shoots.length || a.name.localeCompare(b.name))}
      />
    );
  }

  return (
    <PageBody wide>
      <PageHeader title="Crew & talent" description="The freelance crew database, availability and holds, crew search by location, suppliers and contacts.">
        <Tabs
          base="/crew"
          active={tab}
          tabs={[
            { id: "database", label: "Crew", count: crew.length },
            { id: "map", label: "Map" },
            { id: "search", label: "Find crew" },
            { id: "bookings", label: "Bookings & holds", count: holds.length },
            { id: "availability", label: "Availability" },
            { id: "suppliers", label: "Suppliers" },
            { id: "contacts", label: "Contacts" },
          ]}
        />
      </PageHeader>

      {tab === "database" && (
        <TableBlock
          hub={hub}
          table="crew"
          tableKey="crew"
          rows={plain(crewRows)}
          fields={crewFields}
          titleField="name"
          views={["grid", "gallery", "form"]}
          galleryFields={["role", "baseTown", "experience", "docsStatus"]}
          href="/crew/{id}"
          canCreate
          createLabel="Add crew member"
          createDefaults={{ lat: 0, lng: 0, travelRadiusMiles: 60, docsStatus: "missing", source: "Added by the team", gdprConsent: false, kit: [], experience: [], roles: [] }}
          presets={[
            { name: "By role", config: { groupBy: "role" } },
            { name: "Docs to chase", config: { filters: { docsStatus: "missing" } } },
          ]}
        />
      )}

      {tab === "map" && (await crewMap())}

      {tab === "search" && <CrewSearch projectId={null} defaultCentre={null} dates={[]} searches={await loadSearches(hub, null)} />}

      {tab === "bookings" && (
        <TableBlock
          hub={hub}
          table="crewBookings"
          tableKey="crewBookings"
          rows={plain(bookings)}
          fields={bookingFields(names)}
          titleField="role"
          views={["grid", "kanban", "form"]}
          kanbanField="status"
          canCreate
          createLabel="Book crew"
          createDefaults={{ status: "pencil", backup: false }}
          presets={[
            { name: "Holds expiring", config: { filters: { status: "pencil" }, sort: { key: "holdExpires", dir: "asc" } } },
            { name: "By project", config: { groupBy: "projectId" } },
          ]}
        />
      )}

      {tab === "availability" && (
        <TableBlock
          hub={hub}
          table="crewAvailability"
          tableKey="crewAvailability"
          rows={plain(availability.filter((row) => row.date >= today))}
          fields={inForm(
            [f.ref("crewId", "Crew", names.crew, "/crew/{id}", { width: "14rem" }), f.date("date", "Date"), f.sel("status", "Status", "crewAvailability"), f.text("note", "Note")],
            ["crewId", "date", "status", "note"],
            ["crewId", "date"],
          )}
          titleField="crewId"
          views={["calendar", "grid", "form"]}
          dateField="date"
          canCreate
          createLabel="Add availability"
          createDefaults={{ status: "unavailable" }}
        />
      )}

      {tab === "suppliers" && (
        <TableBlock
          hub={hub}
          table="suppliers"
          tableKey="suppliers"
          rows={plain(suppliers)}
          fields={inForm(
            [f.text("name", "Supplier", { width: "14rem" }), f.sel("kind", "Kind", "supplierKind"), f.text("town", "Town"), f.text("contactName", "Contact"), f.text("email", "Email"), f.text("phone", "Phone"), f.long("notes", "Notes")],
            ["name", "kind", "town", "contactName", "email", "phone", "notes"],
            ["name", "kind"],
          )}
          titleField="name"
          views={["grid", "form"]}
          canCreate
          createLabel="Add supplier"
          createDefaults={{}}
        />
      )}

      {tab === "contacts" && (
        <TableBlock
          hub={hub}
          table="contacts"
          tableKey="contacts"
          rows={plain(contacts)}
          fields={inForm(
            [f.text("name", "Name", { width: "14rem" }), f.text("company", "Company"), f.ref("clientId", "Client", names.clients), f.text("jobTitle", "Job title"), f.sel("kind", "Kind", "contactKind"), f.text("email", "Email"), f.text("phone", "Phone")],
            ["name", "company", "clientId", "jobTitle", "kind", "email", "phone"],
            ["name", "company"],
          )}
          titleField="name"
          views={["grid", "form"]}
          canCreate
          createLabel="Add contact"
          createDefaults={{ kind: "client" }}
          presets={[{ name: "By company", config: { groupBy: "kind" } }]}
        />
      )}
    </PageBody>
  );
}
