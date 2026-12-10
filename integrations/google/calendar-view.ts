import { format } from "date-fns";

import { inDublin } from "@/lib/dates";
import { addDays, dublinInstant } from "./event-input";
import type { CalendarEvent } from "./types";

/** YYYY-MM-DD of an instant (or an all-day date) in Irish time. */
export function dublinDay(value: string | Date): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return format(inDublin(value), "yyyy-MM-dd");
}

/** The Monday of the week holding `day` (YYYY-MM-DD). */
export function mondayOf(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/** The seven days of a week and the instants that bound it, for a ?week= value or today. */
export function weekRange(weekParam: string | undefined, now = new Date()) {
  const valid = weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) && !Number.isNaN(Date.parse(weekParam));
  const monday = mondayOf(valid ? weekParam : dublinDay(now));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return {
    monday,
    days,
    from: dublinInstant(monday),
    to: dublinInstant(addDays(monday, 7)),
    previous: addDays(monday, -7),
    next: addDays(monday, 7),
  };
}

/** Events that fall on a day: timed events on the day they start, all-day events on every day they cover. */
export function eventsOnDay(events: CalendarEvent[], day: string): CalendarEvent[] {
  return events
    .filter((e) => (e.allDay ? e.start <= day && day < e.end : dublinDay(e.start) === day))
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
}

/** The form's starting values for an existing meeting. */
export function formDefaults(event: CalendarEvent) {
  const time = (iso: string) => format(inDublin(iso), "HH:mm");
  return {
    title: event.title,
    startDate: dublinDay(event.start),
    startTime: event.allDay ? "09:00" : time(event.start),
    endDate: event.allDay ? addDays(event.end, -1) : dublinDay(event.end),
    endTime: event.allDay ? "10:00" : time(event.end),
    allDay: event.allDay,
    location: event.location ?? "",
    description: event.description ?? "",
    attendees: (event.attendees ?? []).join(", "),
    hasMeet: Boolean(event.meetingLink),
  };
}
