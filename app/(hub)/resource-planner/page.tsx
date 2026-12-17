import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/dates";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { weekDays } from "@/lib/resourcing";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Resource planner" };

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export default async function ResourcePlannerPage({ searchParams }: { searchParams: Promise<{ tab?: string; week?: string }> }) {
  const hub = await staffHub();
  const { tab = "week", week = "0" } = await searchParams;
  const offset = Math.max(-8, Math.min(26, Number(week) || 0));
  const days = weekDays(new Date(), offset);
  const names = await lookups(hub);
  const [profiles, assignments, leave, bookings, shootDays, kitBookings, equipment] = await Promise.all([
    hub.load("profiles"),
    hub.load("assignments"),
    hub.load("leave"),
    hub.load("crewBookings"),
    hub.load("shootDays"),
    hub.load("kitBookings"),
    hub.load("equipment"),
  ]);
  const staff = profiles.filter((row) => (row.role === "leadership" || row.role === "employee") && row.active);
  const dayOf = new Map(shootDays.map((row) => [row.id, row]));
  const short = (projectId: string) => names.projectNames[projectId]?.split(" · ")[0] ?? "";

  const staffRows = staff.map((person) => {
    const cells = days.map((date) => {
      const off = leave.find((row) => row.userId === person.id && row.status !== "declined" && row.start <= date && row.end >= date);
      const work = assignments.filter((row) => row.kind === "staff" && row.personId === person.id && row.start <= date && row.end >= date);
      const hours = work.reduce((sum, row) => sum + row.hoursPerDay, 0);
      return { off, work, hours };
    });
    const capacity = person.weeklyHours - cells.filter((cell) => cell.off?.status === "approved").length * (person.weeklyHours / 5);
    const booked = cells.reduce((sum, cell) => sum + cell.hours, 0);
    return { person, cells, capacity, booked };
  });

  const crewThisWeek = bookings.filter((row) => {
    const day = dayOf.get(row.shootDayId);
    return day && days.includes(day.date) && row.status !== "released" && row.status !== "declined";
  });
  const crewIds = [...new Set(crewThisWeek.map((row) => row.crewId))];
  const kitThisWeek = kitBookings.filter((row) => days.includes(dayOf.get(row.shootDayId)?.date ?? ""));
  const kitIds = [...new Set(kitThisWeek.map((row) => row.equipmentId))];

  return (
    <PageBody wide>
      <PageHeader title="Resource planner" description="Who's on what across staff, regular freelancers and kit. Check here before quoting dates.">
        <Tabs
          base="/resource-planner"
          active={tab}
          tabs={[
            { id: "week", label: "Week view" },
            { id: "assignments", label: "Assignments" },
          ]}
        />
      </PageHeader>

      {tab === "week" && (
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-2">
            <Button asChild size="icon-sm" variant="outline">
              <Link href={`/resource-planner?week=${offset - 1}`} aria-label="Previous week">
                <ChevronLeft className="size-4" />
              </Link>
            </Button>
            <span className="text-sm font-medium">
              Week of {formatDate(days[0])}
              {offset === 0 && " (this week)"}
            </span>
            <Button asChild size="icon-sm" variant="outline">
              <Link href={`/resource-planner?week=${offset + 1}`} aria-label="Next week">
                <ChevronRight className="size-4" />
              </Link>
            </Button>
            {offset !== 0 && (
              <Link href="/resource-planner" className="text-xs text-muted-foreground underline">
                Back to this week
              </Link>
            )}
          </div>

          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="w-48 px-4 py-2 font-medium">Team</th>
                  {days.map((date, i) => (
                    <th key={date} className="px-2 py-2 font-medium">
                      {DAY[i]} {formatDate(date).slice(0, 5)}
                    </th>
                  ))}
                  <th className="w-28 px-4 py-2 text-right font-medium">Booked</th>
                </tr>
              </thead>
              <tbody>
                {staffRows.map(({ person, cells, capacity, booked }) => {
                  const pct = capacity ? Math.round((booked / capacity) * 100) : 0;
                  return (
                    <tr key={person.id} className="border-b last:border-0 align-top">
                      <td className="px-4 py-2">
                        <div className="font-medium">{person.fullName}</div>
                        <div className="text-xs text-muted-foreground">{person.title}</div>
                      </td>
                      {cells.map((cell, i) => (
                        <td key={i} className="px-2 py-2">
                          {cell.off ? (
                            <span className={cn("block rounded px-2 py-1 text-xs", cell.off.status === "approved" ? "bg-secondary" : "border border-dashed")}>
                              {cell.off.status === "approved" ? "On leave" : "Leave requested"}
                            </span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {cell.work.map((row) => (
                                <span key={row.id} className="block truncate rounded bg-info-soft px-2 py-1 text-xs" title={`${names.projects[row.projectId]} · ${row.hoursPerDay}h`}>
                                  {short(row.projectId)} · {row.hoursPerDay}h
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      ))}
                      <td className={cn("px-4 py-2 text-right tabular-nums", pct > 100 ? "text-destructive" : pct > 85 ? "text-[color-mix(in_oklch,var(--warning)_75%,var(--foreground))]" : "text-success")}>
                        {booked}h / {Math.round(capacity)}h
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="overflow-x-auto p-0">
              <div className="px-4 pt-4 text-sm font-semibold">Freelancers booked</div>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {crewIds.map((crewId) => (
                    <tr key={crewId} className="border-t">
                      <td className="w-44 px-4 py-2">
                        <Link href={`/crew/${crewId}`} className="font-medium hover:underline">
                          {names.crew[crewId]}
                        </Link>
                      </td>
                      {days.map((date) => {
                        const row = crewThisWeek.find((b) => b.crewId === crewId && dayOf.get(b.shootDayId)?.date === date);
                        return (
                          <td key={date} className="px-1 py-2">
                            {row && (
                              <span className={cn("block truncate rounded px-1.5 py-1 text-[11px]", row.status === "confirmed" ? "bg-success-soft" : "bg-highlight-soft")} title={`${row.role} · ${row.status}${row.backup ? " (backup)" : ""}`}>
                                {short(row.projectId)}
                                {row.backup ? " (backup)" : ""}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {crewIds.length === 0 && <p className="px-4 pb-4 text-sm text-muted-foreground">No freelancers booked this week.</p>}
            </Card>
            <Card className="overflow-x-auto p-0">
              <div className="px-4 pt-4 text-sm font-semibold">Kit out</div>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {kitIds.map((kitId) => (
                    <tr key={kitId} className="border-t">
                      <td className="w-44 px-4 py-2 font-medium">{equipment.find((row) => row.id === kitId)?.name}</td>
                      {days.map((date) => {
                        const row = kitThisWeek.find((b) => b.equipmentId === kitId && dayOf.get(b.shootDayId)?.date === date);
                        return (
                          <td key={date} className="px-1 py-2">
                            {row && <span className="block truncate rounded bg-secondary px-1.5 py-1 text-[11px]">{short(row.projectId)}</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {kitIds.length === 0 && <p className="px-4 pb-4 text-sm text-muted-foreground">No kit booked this week.</p>}
            </Card>
          </div>
        </div>
      )}

      {tab === "assignments" && (
        <TableBlock
          hub={hub}
          table="assignments"
          tableKey="assignments"
          rows={plain(assignments)}
          fields={inForm(
            [
              f.text("personName", "Who", { width: "12rem" }),
              f.text("kind", "Kind"),
              f.ref("projectId", "Project", names.projects, "/projects/{id}"),
              f.date("start", "From"),
              f.date("end", "To"),
              f.num("hoursPerDay", "Hours a day"),
              f.text("note", "Note"),
            ],
            ["personName", "projectId", "start", "end", "hoursPerDay", "note"],
            ["personName", "projectId", "start", "end"],
          )}
          titleField="personName"
          views={["gantt", "grid", "form"]}
          startField="start"
          endField="end"
          canCreate
          createLabel="Add assignment"
          createDefaults={{ kind: "staff", personId: hub.user.id, hoursPerDay: 7.5 }}
          presets={[{ name: "By person", config: { view: "grid", groupBy: "kind" } }]}
        />
      )}
    </PageBody>
  );
}
