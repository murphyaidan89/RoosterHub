import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { CalendarBanner } from "@/components/calendar/calendar-banner";
import { MonthGrid, TimeGrid, YearGrid } from "@/components/calendar/views";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { staffHub } from "@/lib/hub";
import { cn } from "@/lib/utils";
import { getGoogleWorkspace, type CalendarEvent } from "@/integrations/google";
import { CALENDAR_VIEWS, calendarRange, dublinDay, type CalendarView } from "@/integrations/google/calendar-view";
import { addDays } from "@/integrations/google/event-input";

export const metadata: Metadata = { title: "Calendar" };

const VIEW_LABELS: Record<CalendarView, string> = { day: "Day", week: "Week", month: "Month", year: "Year" };
/** How many events Google is asked for at most, per view. */
const LIMITS: Record<CalendarView, number> = { day: 100, week: 250, month: 1000, year: 2500 };

type Params = { view?: string; date?: string; week?: string; saved?: string; removed?: string };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireStaff();
  const params = await searchParams;
  const { adapter, connection } = await getGoogleWorkspace(user);
  const live = adapter.source === "live";
  // ?week= links from before the view switcher still open that week.
  const range = calendarRange(
    typeof params.view === "string" ? params.view : params.week ? "week" : undefined,
    typeof params.date === "string" ? params.date : typeof params.week === "string" ? params.week : undefined,
  );
  const today = dublinDay(new Date());
  const here = (view: CalendarView, date: string) => `/calendar?view=${view}&date=${date}`;
  const back = here(range.view, range.date);

  let events: CalendarEvent[] = [];
  let failed = false;
  try {
    events = await adapter.listEvents({ from: range.from, to: range.to, limit: LIMITS[range.view] });
  } catch {
    failed = true;
  }
  // The hub's own shoot days sit on the calendar as all-day entries that open the shoot day.
  const hub = await staffHub();
  const [shootDays, projects] = await Promise.all([hub.load("shootDays"), hub.load("projects")]);
  const projectNames = new Map(projects.map((row) => [row.id, row.name]));
  const shoots: CalendarEvent[] = shootDays
    .filter((day) => day.date >= range.firstDay && day.date <= range.lastDay)
    .map((day) => ({
      id: `hub-shoot-${day.id}`,
      title: `Shoot: ${projectNames.get(day.projectId) ?? "Project"}${day.callTime ? ` · call ${day.callTime}` : ""}`,
      start: day.date,
      end: addDays(day.date, 1),
      allDay: true,
      location: day.location,
      meetingLink: null,
      attendeeCount: 0,
      url: null,
      hubHref: `/production/${day.id}`,
    }));
  events = [...shoots, ...events];
  const canEdit = connection.canEditCalendar;
  const newDate = range.firstDay <= today && today <= range.lastDay ? today : range.view === "month" || range.view === "year" ? range.date : range.firstDay;
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(range.firstDay, i));

  return (
    <PageBody wide>
      <PageHeader
        title="Calendar"
        description="Your meetings and the studio's shoot days in one place. Add, change and remove meetings, and join calls straight from here."
        actions={
          canEdit && (
            <Button asChild>
              <Link href={`/calendar/new?date=${newDate}&back=${encodeURIComponent(back)}`} data-testid="new-meeting">
                <Plus /> New meeting
              </Link>
            </Button>
          )
        }
      />
      <CalendarBanner connection={connection} live={live} manageInSettings={hub.isLeadership} />
      {params.saved && (
        <p className="mb-4 rounded-md border bg-secondary/40 px-3 py-2 text-sm" role="status">
          Meeting saved.
        </p>
      )}
      {params.removed && (
        <p className="mb-4 rounded-md border bg-secondary/40 px-3 py-2 text-sm" role="status">
          Meeting removed.
        </p>
      )}
      {failed && (
        <p className="mb-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" role="status">
          Couldn&apos;t reach Google Calendar just now. Try again in a minute.
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={here(range.view, today)}>Today</Link>
          </Button>
          <Button asChild variant="ghost" size="icon-sm" aria-label={`Previous ${range.view}`}>
            <Link href={here(range.view, range.previous)}>
              <ChevronLeft />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon-sm" aria-label={`Next ${range.view}`}>
            <Link href={here(range.view, range.next)}>
              <ChevronRight />
            </Link>
          </Button>
          <h2 className="ml-1 text-lg font-semibold" data-testid="calendar-label">
            {range.label}
          </h2>
        </div>
        <nav className="flex rounded-lg border p-0.5" aria-label="Calendar view">
          {CALENDAR_VIEWS.map((view) => (
            <Link
              key={view}
              href={here(view, range.date)}
              aria-current={view === range.view ? "page" : undefined}
              data-testid={`view-${view}`}
              className={cn(
                "rounded-md px-3 py-1 text-sm text-muted-foreground hover:text-foreground",
                view === range.view && "bg-secondary font-medium text-foreground",
              )}
            >
              {VIEW_LABELS[view]}
            </Link>
          ))}
        </nav>
      </div>

      {range.view === "day" && <TimeGrid days={[range.date]} events={events} today={today} canEdit={canEdit} back={back} />}
      {range.view === "week" && <TimeGrid days={weekDays} events={events} today={today} canEdit={canEdit} back={back} />}
      {range.view === "month" && <MonthGrid date={range.date} events={events} today={today} canEdit={canEdit} back={back} />}
      {range.view === "year" && <YearGrid date={range.date} events={events} today={today} />}
    </PageBody>
  );
}
