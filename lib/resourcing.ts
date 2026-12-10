import { addDays, format, startOfWeek } from "date-fns";

import { inDublin } from "@/lib/dates";

/** Monday to Friday of the week containing `now`, as YYYY-MM-DD. */
export function weekDays(now: Date, weekOffset = 0): string[] {
  const monday = startOfWeek(inDublin(now), { weekStartsOn: 1 });
  return Array.from({ length: 5 }, (_, i) => format(addDays(monday, i + weekOffset * 7), "yyyy-MM-dd"));
}
