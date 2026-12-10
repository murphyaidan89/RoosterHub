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

// --- Day, week, month and year views -----------------------------------------

export const CALENDAR_VIEWS = ["day", "week", "month", "year"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function parts(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return { y, m, d };
}

function iso(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}

/** Same day of the month `n` months on, clamped to the month's last day (31/01 + 1 month = 28/02). */
export function addMonths(day: string, n: number): string {
  const { y, m, d } = parts(day);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return iso(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(d, last));
}

export function ddmmyyyy(day: string) {
  const { y, m, d } = parts(day);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(day: string) {
  const { y, m, d } = parts(day);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** The weeks (Monday to Sunday) that cover a month, as rows of seven days. */
export function monthGrid(year: number, month: number): string[][] {
  const start = mondayOf(iso(year, month, 1));
  const lastDay = iso(year, month + 1, 0);
  const weeks: string[][] = [];
  for (let monday = start; monday <= lastDay; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  }
  return weeks;
}

export type CalendarRange = {
  view: CalendarView;
  date: string;
  /** First and last day shown (for month view, the whole weeks around the month). */
  firstDay: string;
  lastDay: string;
  from: Date;
  to: Date;
  previous: string;
  next: string;
  label: string;
};

/** What a view shows for a date, and where the arrows go. */
export function calendarRange(viewParam: string | undefined, dateParam: string | undefined, now = new Date()): CalendarRange {
  const view: CalendarView = CALENDAR_VIEWS.includes(viewParam as CalendarView) ? (viewParam as CalendarView) : "week";
  const valid = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && !Number.isNaN(Date.parse(dateParam));
  const date = valid ? dateParam : dublinDay(now);
  const { y, m } = parts(date);
  let firstDay: string;
  let lastDay: string;
  let previous: string;
  let next: string;
  let label: string;
  switch (view) {
    case "day":
      firstDay = lastDay = date;
      previous = addDays(date, -1);
      next = addDays(date, 1);
      label = `${WEEKDAYS[weekdayIndex(date)]} ${ddmmyyyy(date)}`;
      break;
    case "week":
      firstDay = mondayOf(date);
      lastDay = addDays(firstDay, 6);
      previous = addDays(firstDay, -7);
      next = addDays(firstDay, 7);
      label = `${ddmmyyyy(firstDay)} – ${ddmmyyyy(lastDay)}`;
      break;
    case "month": {
      const weeks = monthGrid(y, m);
      firstDay = weeks[0][0];
      lastDay = weeks[weeks.length - 1][6];
      previous = addMonths(iso(y, m, 1), -1);
      next = addMonths(iso(y, m, 1), 1);
      label = `${MONTHS[m - 1]} ${y}`;
      break;
    }
    case "year":
      firstDay = iso(y, 1, 1);
      lastDay = iso(y, 12, 31);
      previous = iso(y - 1, 1, 1);
      next = iso(y + 1, 1, 1);
      label = String(y);
      break;
  }
  return { view, date, firstDay, lastDay, from: dublinInstant(firstDay), to: dublinInstant(addDays(lastDay, 1)), previous, next, label };
}

export { MONTHS, WEEKDAYS };

/** A timed event placed in a day's hour grid: minutes from midnight, and its lane among overlapping events. */
export type PlacedEvent = { event: CalendarEvent; startMin: number; endMin: number; lane: number; lanes: number };

/** Lays out one day's timed events side by side where they overlap, as Google and Apple Calendar do. */
export function layoutDay(events: CalendarEvent[], day: string): PlacedEvent[] {
  const dayStart = dublinInstant(day).getTime();
  const dayEnd = dublinInstant(addDays(day, 1)).getTime();
  const minutes = (ms: number) => Math.round((ms - dayStart) / 60000);
  const timed = events
    .filter((e) => !e.allDay && new Date(e.start).getTime() < dayEnd && new Date(e.end).getTime() > dayStart)
    .map((event) => {
      const startMin = Math.max(0, minutes(new Date(event.start).getTime()));
      const endMin = Math.min(minutes(dayEnd), Math.max(startMin + 15, minutes(new Date(event.end).getTime())));
      return { event, startMin, endMin, lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  // Group overlapping events into clusters, then give each a free lane.
  let cluster: PlacedEvent[] = [];
  let clusterEnd = -1;
  const finish = () => {
    const lanes = Math.max(1, ...cluster.map((p) => p.lane + 1));
    for (const placed of cluster) placed.lanes = lanes;
    cluster = [];
  };
  for (const placed of timed) {
    if (placed.startMin >= clusterEnd) {
      finish();
      clusterEnd = -1;
    }
    const taken = new Set(cluster.filter((p) => p.endMin > placed.startMin).map((p) => p.lane));
    let lane = 0;
    while (taken.has(lane)) lane += 1;
    placed.lane = lane;
    cluster.push(placed);
    clusterEnd = Math.max(clusterEnd, placed.endMin);
  }
  finish();
  return timed;
}

/**
 * Where to go after a change: the calendar view you came from, if the form
 * says so (only ever a /calendar address), else the week of the meeting.
 */
export function backTo(back: unknown, date: string | null, flag: "saved" | "removed"): string {
  const safe = safeBack(back, "") || null;
  const url = new URL(safe ?? (date ? `/calendar?view=week&date=${date}` : "/calendar"), "http://hub.local");
  url.searchParams.delete("saved");
  url.searchParams.delete("removed");
  url.searchParams.set(flag, "1");
  return `${url.pathname}${url.search}`;
}

/** A safe /calendar address to come back to, or the default. */
export function safeBack(back: unknown, fallback = "/calendar"): string {
  return typeof back === "string" && /^\/calendar(\?[A-Za-z0-9=&_.-]*)?$/.test(back) ? back : fallback;
}
