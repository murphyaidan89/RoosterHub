import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MapPin, Pencil, Plus, Users, Video } from "lucide-react";

import { CalendarBanner } from "@/components/calendar/calendar-banner";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { getGoogleWorkspace, type CalendarEvent } from "@/integrations/google";
import { dublinDay, eventsOnDay, weekRange } from "@/integrations/google/calendar-view";

export const metadata: Metadata = { title: "Calendar" };

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function shortDate(day: string) {
  const [y, m, d] = day.split("-");
  return { dm: `${d}/${m}`, full: `${d}/${m}/${y}` };
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; saved?: string; removed?: string }>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const { adapter, connection } = await getGoogleWorkspace(user);
  const live = adapter.source === "live";
  const week = weekRange(typeof params.week === "string" ? params.week : undefined);
  const today = dublinDay(new Date());

  let events: CalendarEvent[] = [];
  let failed = false;
  try {
    events = await adapter.listEvents({ from: week.from, to: week.to, limit: 250 });
  } catch {
    failed = true;
  }
  const canEdit = connection.canEditCalendar;
  const first = shortDate(week.days[0]).full;
  const last = shortDate(week.days[6]).full;

  return (
    <PageBody wide>
      <PageHeader
        title="Calendar"
        description="Your week in one view. Add, change and remove meetings, and join calls straight from here."
        actions={
          canEdit && (
            <Button asChild>
              <Link href={`/calendar/new?date=${week.days.includes(today) ? today : week.monday}`} data-testid="new-meeting">
                <Plus /> New meeting
              </Link>
            </Button>
          )
        }
      />
      <CalendarBanner connection={connection} live={live} />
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

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon-sm" aria-label="Previous week">
          <Link href={`/calendar?week=${week.previous}`}>
            <ChevronLeft />
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/calendar">Today</Link>
        </Button>
        <Button asChild variant="outline" size="icon-sm" aria-label="Next week">
          <Link href={`/calendar?week=${week.next}`}>
            <ChevronRight />
          </Link>
        </Button>
        <h2 className="ml-2 text-sm font-semibold" data-testid="calendar-week">
          {first} – {last}
        </h2>
      </div>

      <div className="grid gap-3 md:grid-cols-7" data-testid="calendar-grid">
        {week.days.map((day, index) => {
          const dayEvents = eventsOnDay(events, day);
          const isToday = day === today;
          return (
            <section
              key={day}
              aria-label={`${DAY_NAMES[index]} ${shortDate(day).full}`}
              className={cn("flex min-h-40 flex-col gap-2 rounded-xl border p-2", isToday && "border-highlight/60 bg-highlight/5")}
            >
              <div className="flex items-center justify-between px-1">
                <span className={cn("text-xs font-semibold", isToday ? "text-foreground" : "text-muted-foreground")}>
                  {DAY_NAMES[index]} {shortDate(day).dm}
                  {isToday && " · Today"}
                </span>
                {canEdit && (
                  <Link
                    href={`/calendar/new?date=${day}`}
                    className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    aria-label={`Add a meeting on ${shortDate(day).full}`}
                  >
                    <Plus className="size-3.5" />
                  </Link>
                )}
              </div>
              {dayEvents.length === 0 ? (
                <p className="px-1 text-xs text-muted-foreground">Free</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {dayEvents.map((event) => (
                    <EventCard key={`${event.id}-${day}`} event={event} canEdit={canEdit} week={week.monday} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </PageBody>
  );
}

function EventCard({ event, canEdit, week }: { event: CalendarEvent; canEdit: boolean; week: string }) {
  const past = new Date(event.end) < new Date();
  return (
    <li className={cn("flex flex-col gap-1 rounded-lg border bg-card p-2 text-xs", past && "opacity-60")} data-testid="calendar-event">
      <span className="text-muted-foreground">{event.allDay ? "All day" : `${formatTime(event.start)}–${formatTime(event.end)}`}</span>
      <span className="text-sm font-medium leading-snug">{event.title}</span>
      {event.location && (
        <span className="flex items-center gap-1 text-muted-foreground">
          <MapPin className="size-3 shrink-0" aria-hidden /> <span className="truncate">{event.location}</span>
        </span>
      )}
      {event.attendeeCount > 0 && (
        <span className="flex items-center gap-1 text-muted-foreground">
          <Users className="size-3" aria-hidden /> {event.attendeeCount}
        </span>
      )}
      <div className="mt-1 flex flex-wrap gap-1.5">
        {event.meetingLink && !past && (
          <Button asChild size="sm" className="h-7 px-2 text-xs">
            <a href={event.meetingLink} target="_blank" rel="noreferrer" data-testid="join-meeting">
              <Video className="size-3.5" /> Join
            </a>
          </Button>
        )}
        {canEdit && (
          <Button asChild size="sm" variant="outline" className="h-7 px-2 text-xs">
            <Link href={`/calendar/${encodeURIComponent(event.id)}?week=${week}`} data-testid="edit-meeting">
              <Pencil className="size-3" /> Edit
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}
