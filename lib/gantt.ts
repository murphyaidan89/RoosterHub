import { addDays, differenceInCalendarDays, format, parseISO, startOfMonth, startOfWeek } from "date-fns";

/**
 * Date maths for the shared timeline (Gantt) view: the visible range, moving
 * and stretching a bar by whole days, and packing bars into shared lanes.
 * Dates are plain YYYY-MM-DD strings, as the store keeps them.
 */

export type GanttScale = "day" | "week" | "month";

/** Pixels per day at each zoom level. */
export const DAY_WIDTH: Record<GanttScale, number> = { day: 36, week: 16, month: 5 };

export type Span = { start: string; end: string };

const iso = (date: Date) => format(date, "yyyy-MM-dd");

/** Start and end in order, falling back to one another when only one is set. */
export function spanOf(start: unknown, end: unknown): Span | null {
  const s = typeof start === "string" && start ? start.slice(0, 10) : null;
  const e = typeof end === "string" && end ? end.slice(0, 10) : null;
  if (!s && !e) return null;
  const a = s ?? e!;
  const b = e ?? s!;
  return a <= b ? { start: a, end: b } : { start: b, end: a };
}

/**
 * The days the chart shows: from a Monday on or before the earliest bar (or a
 * week before today) to at least three weeks after the latest bar or today.
 */
export function visibleRange(spans: Span[], today: string, scale: GanttScale): { from: string; days: number } {
  const t = parseISO(today);
  const starts = spans.map((span) => parseISO(span.start).getTime());
  const ends = spans.map((span) => parseISO(span.end).getTime());
  const min = new Date(Math.min(addDays(t, -7).getTime(), ...starts));
  const max = new Date(Math.max(addDays(t, 21).getTime(), ...ends));
  const from = scale === "month" ? startOfMonth(min) : startOfWeek(addDays(min, -3), { weekStartsOn: 1 });
  const pad = scale === "month" ? 45 : 14;
  return { from: iso(from), days: differenceInCalendarDays(max, from) + pad };
}

export const dayOffset = (from: string, date: string) => differenceInCalendarDays(parseISO(date), parseISO(from));
export const shiftDate = (date: string, days: number) => iso(addDays(parseISO(date), days));
export const dateAt = (from: string, offset: number) => iso(addDays(parseISO(from), offset));

export type DragMode = "move" | "start" | "end";

/** A bar after dragging it `days` days: moved whole, or one end stretched (never past the other end). */
export function dragSpan(span: Span, mode: DragMode, days: number): Span {
  if (!days) return span;
  if (mode === "move") return { start: shiftDate(span.start, days), end: shiftDate(span.end, days) };
  if (mode === "start") {
    const start = shiftDate(span.start, days);
    return { start: start > span.end ? span.end : start, end: span.end };
  }
  const end = shiftDate(span.end, days);
  return { start: span.start, end: end < span.start ? span.start : end };
}

/**
 * Greedy lane packing: bars that don't overlap share a lane, so one person's
 * week reads as a single line (the resource planner). Keeps input order within
 * a lane; returns the lane index for each item.
 */
export function packLanes(spans: Span[]): number[] {
  const order = spans.map((span, index) => ({ span, index })).sort((a, b) => a.span.start.localeCompare(b.span.start) || a.span.end.localeCompare(b.span.end));
  const laneEnds: string[] = [];
  const lanes = new Array<number>(spans.length).fill(0);
  for (const { span, index } of order) {
    let lane = laneEnds.findIndex((end) => end < span.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(span.end);
    } else {
      laneEnds[lane] = span.end;
    }
    lanes[index] = lane;
  }
  return lanes;
}

/** Header ticks: one per month, and one per day or per week below it. */
export function ticks(from: string, days: number, scale: GanttScale) {
  const start = parseISO(from);
  const months: { label: string; offset: number; days: number }[] = [];
  const minor: { label: string; offset: number; days: number; weekend?: boolean }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const label = format(date, "MMM yyyy");
    const last = months[months.length - 1];
    if (last && last.label === label) last.days++;
    else months.push({ label, offset: i, days: 1 });
    if (scale === "day") minor.push({ label: format(date, "EEEEE d"), offset: i, days: 1, weekend: date.getDay() === 0 || date.getDay() === 6 });
    else if (scale === "week" && date.getDay() === 1) minor.push({ label: format(date, "dd/MM"), offset: i, days: Math.min(7, days - i) });
  }
  return { months, minor };
}

/**
 * Joins bars with the same key that sit on back-to-back days into one bar,
 * e.g. a freelancer booked on a project's day 1 and day 2.
 */
export function mergeAdjacent<T extends Span>(items: T[], key: (item: T) => string): T[] {
  const sorted = [...items].sort((a, b) => key(a).localeCompare(key(b)) || a.start.localeCompare(b.start));
  const out: T[] = [];
  for (const item of sorted) {
    const last = out[out.length - 1];
    if (last && key(last) === key(item) && item.start <= shiftDate(last.end, 1)) {
      out[out.length - 1] = { ...last, end: item.end > last.end ? item.end : last.end };
    } else {
      out.push({ ...item });
    }
  }
  return out;
}
