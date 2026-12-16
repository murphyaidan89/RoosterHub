import type { Metadata } from "next";

import { TableBlock } from "@/components/data/table-block";
import { guardSection } from "@/components/page/no-access";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { isoInDays } from "@/lib/dates";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const blocked = guardSection(hub, "people");
  if (blocked) return blocked;
  const { tab = "directory" } = await searchParams;
  const names = await lookups(hub);
  const [profiles, leave, time, rates] = await Promise.all([hub.load("profiles"), hub.load("leave"), hub.load("timeEntries"), hub.load("staffRates")]);
  const team = profiles.filter((row) => row.role === "leadership" || row.role === "employee");
  const rateFor = new Map(rates.map((row) => [row.userId, row.dayRate]));
  const weekAgo = isoInDays(-7);

  return (
    <PageBody wide>
      <PageHeader title="People" description="The team directory, leave and timesheets.">
        <Tabs
          base="/people"
          active={tab}
          tabs={[
            { id: "directory", label: "Directory", count: team.length },
            { id: "leave", label: "Leave", count: leave.filter((row) => row.status === "requested").length },
            { id: "time", label: "Timesheets" },
          ]}
        />
      </PageHeader>
      {tab === "directory" && (
        <TableBlock
          hub={hub}
          table="profiles"
          tableKey="people"
          rows={plain(team.map((row) => ({ ...row, dayRate: rateFor.get(row.id) ?? null })))}
          fields={[
            f.text("fullName", "Name", { width: "13rem" }),
            f.text("title", "Title"),
            f.text("team", "Team"),
            f.sel("role", "Access", "role"),
            f.text("email", "Email", { editable: false }),
            f.text("phone", "Phone"),
            f.num("weeklyHours", "Hours a week"),
            f.money("dayRate", "Internal day rate", { editable: false }),
            f.bool("active", "Active"),
          ]}
          titleField="fullName"
          views={["grid", "gallery"]}
          galleryFields={["title", "team", "email"]}
          presets={[{ name: "By team", config: { groupBy: "team" } }]}
        />
      )}
      {tab === "leave" && (
        <TableBlock
          hub={hub}
          table="leave"
          tableKey="leave"
          rows={plain(leave)}
          fields={inForm(
            [f.ref("userId", "Who", names.allPeople, undefined, { width: "12rem" }), f.sel("kind", "Kind", "leaveKind"), f.date("start", "From"), f.date("end", "To"), f.sel("status", "Status", "leaveStatus"), f.ref("approverId", "Approved by", names.people), f.text("note", "Note")],
            ["userId", "kind", "start", "end", "note"],
            ["userId", "kind", "start", "end"],
          )}
          titleField="userId"
          views={["kanban", "grid", "gantt", "form"]}
          kanbanField="status"
          startField="start"
          endField="end"
          canCreate
          createLabel="Add leave"
          createDefaults={{ status: "requested", kind: "annual" }}
        />
      )}
      {tab === "time" && (
        <TableBlock
          hub={hub}
          table="timeEntries"
          tableKey="timeEntries"
          rows={plain(time)}
          fields={inForm(
            [f.ref("userId", "Who", names.allPeople, undefined, { width: "12rem" }), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.date("date", "Date"), f.num("hours", "Hours"), f.bool("billable", "Billable"), f.text("note", "Note")],
            ["userId", "projectId", "date", "hours", "billable", "note"],
            ["userId", "projectId", "date", "hours"],
          )}
          titleField="date"
          views={["grid", "calendar", "form"]}
          dateField="date"
          canCreate
          createLabel="Log time"
          createDefaults={{ userId: hub.user.id, billable: true, date: isoInDays(0) }}
          presets={[
            { name: "Last 7 days by person", config: { groupBy: "userId", filters: {} } },
            { name: "By project", config: { groupBy: "projectId" } },
          ]}
          emptyText={`No time logged since ${weekAgo}.`}
        />
      )}
    </PageBody>
  );
}
