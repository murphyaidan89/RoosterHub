import { TZDate } from "@date-fns/tz";
import { z } from "zod";

import { HUB_TIME_ZONE } from "@/lib/dates";
import type { CalendarEventInput } from "./types";

/** Calendar event ids from Google: letters, digits, underscores (recurring instances) and hyphens. */
export const eventIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,1024}$/);

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time.");

/** Validates the Calendar form (zod for every input, CLAUDE.md). */
export const eventInputSchema = z
  .object({
    title: z.string().trim().min(1, "Give the meeting a title.").max(300),
    startDate: date,
    startTime: z.string(),
    endDate: date,
    endTime: z.string(),
    allDay: z.boolean(),
    location: z.string().trim().max(500),
    description: z.string().trim().max(8000),
    attendees: z.array(z.email("One of the guest addresses isn't an email address.")).max(100),
    addMeet: z.boolean(),
    notifyGuests: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (!value.allDay) {
      if (!time.safeParse(value.startTime).success) ctx.addIssue({ code: "custom", message: "Choose a start time.", path: ["startTime"] });
      if (!time.safeParse(value.endTime).success) ctx.addIssue({ code: "custom", message: "Choose an end time.", path: ["endTime"] });
    }
    const start = value.allDay ? value.startDate : `${value.startDate}T${value.startTime}`;
    const end = value.allDay ? value.endDate : `${value.endDate}T${value.endTime}`;
    if (value.allDay ? end < start : end <= start) {
      ctx.addIssue({ code: "custom", message: "The meeting has to end after it starts.", path: ["endTime"] });
    }
  });

/** Reads the form's fields. Guests can be separated by commas, semicolons, spaces or new lines. */
export function parseEventForm(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? "");
  return eventInputSchema.safeParse({
    title: text("title"),
    startDate: text("startDate"),
    startTime: text("startTime"),
    endDate: text("endDate") || text("startDate"),
    endTime: text("endTime"),
    allDay: form.get("allDay") === "on",
    location: text("location"),
    description: text("description"),
    attendees: text("attendees")
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean),
    addMeet: form.get("addMeet") === "on",
    notifyGuests: form.get("notifyGuests") === "on",
  });
}

/** A local Irish date and time as a real instant. */
export function dublinInstant(dateValue: string, timeValue = "00:00"): Date {
  const [y, m, d] = dateValue.split("-").map(Number);
  const [hh, mm] = timeValue.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, hh, mm, HUB_TIME_ZONE).getTime());
}

/** YYYY-MM-DD plus n days. */
export function addDays(dateValue: string, days: number): string {
  const [y, m, d] = dateValue.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Google Calendar's start/end for an input. All-day end dates are exclusive. */
export function toGoogleTimes(input: CalendarEventInput) {
  if (input.allDay) {
    return { start: { date: input.startDate }, end: { date: addDays(input.endDate, 1) } };
  }
  return {
    start: { dateTime: `${input.startDate}T${input.startTime}:00`, timeZone: HUB_TIME_ZONE },
    end: { dateTime: `${input.endDate}T${input.endTime}:00`, timeZone: HUB_TIME_ZONE },
  };
}
