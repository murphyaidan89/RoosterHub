import Link from "next/link";
import { Video } from "lucide-react";

import { formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { CalendarEvent } from "@/integrations/google";
import { addDays } from "@/integrations/google/event-input";
import {
  ddmmyyyy,
  dublinDay,
  eventsOnDay,
  layoutDay,
  MONTHS,
  monthGrid,
  weekdayIndex,
} from "@/integrations/google/calendar-view";
import { ScrollToMorning } from "./scroll-to-morning";

const HOUR = 48;
const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Common = { events: CalendarEvent[]; today: string; canEdit: boolean; back: string };

function eventHref(event: CalendarEvent, canEdit: boolean, back: string) {
  if (event.hubHref) return event.hubHref;
  if (canEdit) return `/calendar/${encodeURIComponent(event.id)}?back=${encodeURIComponent(back)}`;
  return event.url ?? null;
}

function dayHref(day: string) {
  return `/calendar?view=day&date=${day}`;
}

/** Day and week views: an hour grid with all-day events above it. */
export function TimeGrid({ days, events, today, canEdit, back }: Common & { days: string[] }) {
  const nowMinutes = (() => {
    const now = new Date();
    const [h, m] = formatTime(now).split(":").map(Number);
    return h * 60 + m;
  })();
  const allDay = days.map((day) => eventsOnDay(events, day).filter((e) => e.allDay));
  const hasAllDay = allDay.some((list) => list.length > 0);
  const columns = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <div className="overflow-hidden rounded-xl border" data-testid="calendar-time-grid">
      <div className="grid border-b bg-card" style={columns}>
        <div />
        {days.map((day) => (
          <Link
            key={day}
            href={dayHref(day)}
            className={cn("flex flex-col items-center gap-0.5 border-l py-2 text-xs hover:bg-accent", day === today && "text-foreground")}
          >
            <span className="text-muted-foreground">{SHORT_DAYS[weekdayIndex(day)]}</span>
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-sm font-semibold",
                day === today && "bg-highlight text-[#1c1b19]",
              )}
            >
              {Number(day.slice(8))}
            </span>
          </Link>
        ))}
      </div>
      {hasAllDay && (
        <div className="grid border-b" style={columns}>
          <div className="px-1 py-1 text-right text-[10px] text-muted-foreground">All day</div>
          {allDay.map((list, i) => (
            <div key={days[i]} className="flex flex-col gap-0.5 border-l p-0.5">
              {list.map((event) => (
                <EventChip key={event.id} event={event} canEdit={canEdit} back={back} />
              ))}
            </div>
          ))}
        </div>
      )}
      <ScrollToMorning hourHeight={HOUR} className="max-h-[70vh] overflow-y-auto">
        <div className="relative grid" style={{ ...columns, height: HOUR * 24 }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-muted-foreground" style={{ top: h * HOUR }}>
                {h === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div key={day} className={cn("relative border-l", day === today && "bg-highlight/5")} data-testid="calendar-day-column">
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="absolute inset-x-0 border-t border-border/60" style={{ top: h * HOUR }} />
              ))}
              {layoutDay(events, day).map(({ event, startMin, endMin, lane, lanes }) => {
                const href = eventHref(event, canEdit, back);
                const height = Math.max(18, ((endMin - startMin) / 60) * HOUR - 2);
                const style = {
                  top: (startMin / 60) * HOUR + 1,
                  height,
                  left: `calc(${(lane / lanes) * 100}% + 2px)`,
                  width: `calc(${100 / lanes}% - 4px)`,
                };
                const past = new Date(event.end) < new Date();
                const body = (
                  <>
                    <span className="block truncate font-medium">{event.title}</span>
                    {height > 30 && (
                      <span className="block truncate opacity-80">
                        {formatTime(event.start)}–{formatTime(event.end)}
                        {event.location ? ` · ${event.location}` : ""}
                      </span>
                    )}
                  </>
                );
                return (
                  <div
                    key={event.id}
                    className={cn(
                      "absolute overflow-hidden rounded-md border border-info/40 bg-info-soft px-1.5 py-0.5 text-[11px] leading-tight text-foreground",
                      past && "opacity-60",
                    )}
                    style={style}
                    data-testid="calendar-event"
                  >
                    {href ? (
                      <Link href={href} className="block h-full" data-testid="edit-meeting" target={canEdit || event.hubHref ? undefined : "_blank"}>
                        {body}
                      </Link>
                    ) : (
                      body
                    )}
                    {event.meetingLink && !past && height > 44 && (
                      <a
                        href={event.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="absolute right-1 bottom-1 flex items-center gap-0.5 rounded bg-foreground px-1 py-0.5 text-[10px] font-medium text-background"
                        data-testid="join-meeting"
                      >
                        <Video className="size-3" /> Join
                      </a>
                    )}
                  </div>
                );
              })}
              {day === today && (
                <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-destructive" style={{ top: (nowMinutes / 60) * HOUR }}>
                  <span className="absolute -top-1 -left-1 size-2 rounded-full bg-destructive" />
                </div>
              )}
            </div>
          ))}
        </div>
      </ScrollToMorning>
    </div>
  );
}

function EventChip({ event, canEdit, back }: { event: CalendarEvent; canEdit: boolean; back: string }) {
  const href = eventHref(event, canEdit, back);
  const label = (
    <>
      {!event.allDay && <span className="text-muted-foreground">{formatTime(event.start)} </span>}
      {event.title}
    </>
  );
  const className = cn(
    "block truncate rounded px-1 py-0.5 text-[11px] leading-tight",
    event.hubHref ? "bg-highlight-soft" : event.allDay ? "bg-info-soft" : "hover:bg-accent",
  );
  return href ? (
    <Link href={href} className={className} data-testid={event.hubHref ? "calendar-shoot" : "calendar-event"} target={canEdit || event.hubHref ? undefined : "_blank"}>
      {label}
    </Link>
  ) : (
    <span className={className} data-testid="calendar-event">
      {label}
    </span>
  );
}

/** Month view: six weeks at most, three events a day, then "+ n more". */
export function MonthGrid({ date, events, today, canEdit, back }: Common & { date: string }) {
  const [y, m] = date.split("-").map(Number);
  const weeks = monthGrid(y, m);
  return (
    <div className="overflow-hidden rounded-xl border" data-testid="calendar-month">
      <div className="grid grid-cols-7 border-b bg-card">
        {SHORT_DAYS.map((name) => (
          <div key={name} className="border-l py-2 text-center text-xs text-muted-foreground first:border-l-0">
            {name}
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} className="grid grid-cols-7 border-b last:border-b-0">
          {week.map((day) => {
            const inMonth = Number(day.slice(5, 7)) === m;
            const list = eventsOnDay(events, day);
            return (
              <div key={day} className={cn("flex min-h-28 flex-col gap-0.5 border-l p-1 first:border-l-0", !inMonth && "bg-muted/30 text-muted-foreground")}>
                <Link
                  href={dayHref(day)}
                  className={cn(
                    "mb-0.5 flex size-6 items-center justify-center self-start rounded-full text-xs hover:bg-accent",
                    day === today && "bg-highlight font-semibold text-[#1c1b19] hover:bg-highlight",
                  )}
                  aria-label={`Open ${ddmmyyyy(day)}`}
                >
                  {Number(day.slice(8))}
                </Link>
                {list.slice(0, 3).map((event) => (
                  <EventChip key={event.id} event={event} canEdit={canEdit} back={back} />
                ))}
                {list.length > 3 && (
                  <Link href={dayHref(day)} className="px-1 text-[11px] text-muted-foreground hover:text-foreground">
                    + {list.length - 3} more
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Year view: twelve small months; busy days are marked, and any day opens its day view. */
export function YearGrid({ date, events, today }: { date: string; events: CalendarEvent[]; today: string }) {
  const year = Number(date.slice(0, 4));
  const busy = new Map<string, number>();
  for (const event of events) {
    if (event.allDay) {
      for (let day = event.start; day < event.end; day = addDays(day, 1)) busy.set(day, (busy.get(day) ?? 0) + 1);
    } else {
      const day = dublinDay(event.start);
      busy.set(day, (busy.get(day) ?? 0) + 1);
    }
  }
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="calendar-year">
      {MONTHS.map((name, index) => {
        const month = index + 1;
        const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
        return (
          <section key={name} aria-label={`${name} ${year}`}>
            <Link href={`/calendar?view=month&date=${monthStart}`} className="mb-2 block text-sm font-semibold hover:underline">
              {name}
            </Link>
            <div className="grid grid-cols-7 gap-y-1 text-center text-[11px]">
              {SHORT_DAYS.map((d) => (
                <span key={d} className="text-muted-foreground">
                  {d[0]}
                </span>
              ))}
              {monthGrid(year, month)
                .flat()
                .map((day) => {
                  const inMonth = Number(day.slice(5, 7)) === month;
                  if (!inMonth) return <span key={day} />;
                  const count = busy.get(day) ?? 0;
                  return (
                    <Link
                      key={day}
                      href={dayHref(day)}
                      title={count ? `${count} event${count === 1 ? "" : "s"}` : undefined}
                      className={cn(
                        "relative mx-auto flex size-6 items-center justify-center rounded-full hover:bg-accent",
                        day === today && "bg-highlight font-semibold text-[#1c1b19] hover:bg-highlight",
                      )}
                    >
                      {Number(day.slice(8))}
                      {count > 0 && day !== today && <span className="absolute bottom-0 size-1 rounded-full bg-info" />}
                    </Link>
                  );
                })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
