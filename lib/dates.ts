import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

/** All dates in the hub are shown in Irish time. */
export const HUB_TIME_ZONE = "Europe/Dublin";

export function inDublin(date: Date | string | number): TZDate {
  return new TZDate(new Date(date), HUB_TIME_ZONE);
}

/** DD/MM/YYYY, e.g. 07/12/2026. */
export function formatDate(date: Date | string | number): string {
  return format(inDublin(date), "dd/MM/yyyy");
}

/** DD/MM/YYYY HH:mm (24-hour), e.g. 07/12/2026 14:30. */
export function formatDateTime(date: Date | string | number): string {
  return format(inDublin(date), "dd/MM/yyyy HH:mm");
}

/** "Monday 07/12/2026": used in page headers. */
export function formatLongDate(date: Date | string | number): string {
  return format(inDublin(date), "EEEE dd/MM/yyyy");
}

export function greeting(date: Date | string | number = new Date()): string {
  const hour = inDublin(date).getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** 24-hour time in Irish time, e.g. 14:30. */
export function formatTime(date: Date | string | number): string {
  return format(inDublin(date), "HH:mm");
}

/** "Today", "Tomorrow" or "Wed 09/12" for a date relative to `now` (Irish time). */
export function dayLabel(date: Date | string | number, now: Date | string | number = new Date()): string {
  const key = (d: Date | string | number) => format(inDublin(d), "yyyy-MM-dd");
  const today = key(now);
  const tomorrow = key(new Date(new Date(now).getTime() + 24 * 60 * 60 * 1000));
  const target = key(date);
  if (target === today) return "Today";
  if (target === tomorrow) return "Tomorrow";
  return format(inDublin(date), "EEE dd/MM");
}

/** Start of the day in Irish time, as a real instant. */
export function startOfDublinDay(date: Date | string | number = new Date()): Date {
  const d = inDublin(date);
  return new Date(new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), HUB_TIME_ZONE).getTime());
}

/** "Wed 09/12/2026": for lists of upcoming days. Accepts YYYY-MM-DD dates too. */
export function formatDayDate(date: Date | string | number): string {
  return format(inDublin(date), "EEE dd/MM/yyyy");
}

/** Today plus `days`, as YYYY-MM-DD (Dublin calendar is close enough for due dates). */
export function isoInDays(days = 0): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}
