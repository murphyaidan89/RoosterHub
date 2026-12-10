import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { eventsOnDay, formDefaults, mondayOf, weekRange } from "@/integrations/google/calendar-view";
import { dublinInstant, parseEventForm, toGoogleTimes } from "@/integrations/google/event-input";
import { createLiveGoogleAdapter, eventRequestBody } from "@/integrations/google/live";
import { mockGoogleAdapter, resetSampleCalendar } from "@/integrations/google/mock";
import { canEditCalendar } from "@/integrations/google/oauth";
import type { CalendarEventInput } from "@/integrations/google/types";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

const base: CalendarEventInput = {
  title: "Edit review",
  startDate: "2026-12-14",
  startTime: "14:00",
  endDate: "2026-12-14",
  endTime: "15:00",
  allDay: false,
  location: "",
  description: "",
  attendees: ["orla@example.com"],
  addMeet: true,
  notifyGuests: true,
};

describe("meeting form", () => {
  it("accepts a normal meeting and splits guests", () => {
    const parsed = parseEventForm(
      form({ title: " Edit review ", startDate: "2026-12-14", startTime: "14:00", endDate: "2026-12-14", endTime: "15:00", attendees: "a@example.com, b@example.com;c@example.com", notifyGuests: "on" }),
    );
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({ title: "Edit review", attendees: ["a@example.com", "b@example.com", "c@example.com"], notifyGuests: true, addMeet: false });
  });

  it("refuses an end before the start, a bad guest and a missing title", () => {
    const ok = { title: "x", startDate: "2026-12-14", startTime: "14:00", endDate: "2026-12-14", endTime: "15:00" };
    expect(parseEventForm(form({ ...ok, endTime: "13:00" })).error?.issues[0].message).toMatch(/end after/);
    expect(parseEventForm(form({ ...ok, attendees: "not-an-email" })).success).toBe(false);
    expect(parseEventForm(form({ ...ok, title: "  " })).success).toBe(false);
  });

  it("sends Irish local times to Google, and exclusive end dates for all-day events", () => {
    expect(toGoogleTimes(base)).toEqual({
      start: { dateTime: "2026-12-14T14:00:00", timeZone: "Europe/Dublin" },
      end: { dateTime: "2026-12-14T15:00:00", timeZone: "Europe/Dublin" },
    });
    expect(toGoogleTimes({ ...base, allDay: true })).toEqual({ start: { date: "2026-12-14" }, end: { date: "2026-12-15" } });
    expect(dublinInstant("2026-07-01", "09:00").toISOString()).toBe("2026-07-01T08:00:00.000Z");
  });
});

describe("changing a Google event", () => {
  it("keeps you and existing guests' replies, adds new guests, and adds Meet only when missing", () => {
    const body = eventRequestBody(
      { ...base, attendees: ["Orla@example.com", "new@example.com"] },
      {
        attendees: [
          { email: "me@example.com", self: true, responseStatus: "accepted" },
          { email: "orla@example.com", responseStatus: "accepted" },
          { email: "gone@example.com", responseStatus: "needsAction" },
        ],
        hasMeet: true,
      },
    );
    expect(body.attendees).toEqual([
      { email: "me@example.com", self: true, responseStatus: "accepted" },
      { email: "orla@example.com", responseStatus: "accepted" },
      { email: "new@example.com" },
    ]);
    expect("conferenceData" in body).toBe(false);
    expect("conferenceData" in eventRequestBody(base)).toBe(true);
  });

  it("creates, updates and deletes with the right calls and guest emails setting", async () => {
    const calls: { method: string; url: string; body?: string }[] = [];
    const event = { id: "ev1", summary: "Edit review", start: { dateTime: "2026-12-14T14:00:00Z" }, end: { dateTime: "2026-12-14T15:00:00Z" } };
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, body: init?.body as string | undefined });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return new Response(JSON.stringify(event), { status: 200 });
    }) as typeof fetch;
    const adapter = createLiveGoogleAdapter("token", fakeFetch);
    await adapter.createEvent(base);
    await adapter.updateEvent("ev1", { ...base, notifyGuests: false });
    await adapter.deleteEvent("ev1", true);
    expect(calls.map((c) => c.method)).toEqual(["POST", "GET", "PATCH", "DELETE"]);
    expect(calls[0].url).toContain("sendUpdates=all");
    expect(calls[2].url).toContain("sendUpdates=none");
    expect(calls[3].url).toContain("sendUpdates=all");
    expect(JSON.parse(calls[0].body!).summary).toBe("Edit review");
  });

  it("knows which saved connections can edit", () => {
    expect(canEditCalendar("https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.events")).toBe(true);
    expect(canEditCalendar("https://www.googleapis.com/auth/calendar.readonly")).toBe(false);
    expect(canEditCalendar(undefined)).toBe(false);
  });
});

describe("week view", () => {
  it("starts weeks on Monday and places events on their Irish day", () => {
    expect(mondayOf("2026-12-10")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    const week = weekRange("2026-12-10");
    expect(week.days[0]).toBe("2026-12-07");
    expect(week.previous).toBe("2026-11-30");
    expect(weekRange("rubbish", new Date("2026-12-10T12:00:00Z")).monday).toBe("2026-12-07");
    const events = [
      { id: "a", title: "Late", start: "2026-12-08T23:30:00Z", end: "2026-12-09T00:30:00Z", allDay: false, location: null, meetingLink: null, attendeeCount: 0, url: null },
      { id: "b", title: "Off", start: "2026-12-08", end: "2026-12-10", allDay: true, location: null, meetingLink: null, attendeeCount: 0, url: null },
    ];
    expect(eventsOnDay(events, "2026-12-08").map((e) => e.id)).toEqual(["b", "a"]);
    expect(eventsOnDay(events, "2026-12-09").map((e) => e.id)).toEqual(["b"]);
    expect(formDefaults(events[1])).toMatchObject({ startDate: "2026-12-08", endDate: "2026-12-09", allDay: true });
  });
});

describe("sample calendar", () => {
  it("adds, changes and removes meetings without touching Google", async () => {
    resetSampleCalendar();
    const created = await mockGoogleAdapter.createEvent(base);
    expect(await mockGoogleAdapter.getEvent(created.id)).toMatchObject({ title: "Edit review", attendees: ["orla@example.com"] });
    await mockGoogleAdapter.updateEvent(created.id, { ...base, title: "Edit review v2" });
    expect((await mockGoogleAdapter.getEvent(created.id))?.title).toBe("Edit review v2");
    await mockGoogleAdapter.deleteEvent(created.id, false);
    expect(await mockGoogleAdapter.getEvent(created.id)).toBeNull();
  });
});

describe("calendar views", async () => {
  const { addMonths, backTo, calendarRange, layoutDay, monthGrid } = await import("@/integrations/google/calendar-view");

  it("works out each view's range, label and arrows", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(calendarRange("day", "2026-12-10", now)).toMatchObject({ label: "Thursday 10/12/2026", previous: "2026-12-09", next: "2026-12-11" });
    expect(calendarRange(undefined, undefined, now)).toMatchObject({ view: "week", firstDay: "2026-12-07", lastDay: "2026-12-13", label: "07/12/2026 – 13/12/2026" });
    expect(calendarRange("month", "2026-12-10", now)).toMatchObject({ label: "December 2026", firstDay: "2026-11-30", lastDay: "2027-01-03", next: "2027-01-01" });
    expect(calendarRange("year", "2026-12-10", now)).toMatchObject({ label: "2026", firstDay: "2026-01-01", lastDay: "2026-12-31", previous: "2025-01-01" });
    expect(calendarRange("decade", "nonsense", now).view).toBe("week");
  });

  it("handles month lengths", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(monthGrid(2027, 2)).toHaveLength(4); // February 2027 starts on a Monday
    expect(monthGrid(2026, 12)[0][0]).toBe("2026-11-30");
  });

  it("puts overlapping meetings side by side", () => {
    const ev = (id: string, start: string, end: string) => ({ id, title: id, start, end, allDay: false, location: null, meetingLink: null, attendeeCount: 0, url: null });
    const placed = layoutDay(
      [ev("a", "2026-12-10T09:00:00Z", "2026-12-10T10:00:00Z"), ev("b", "2026-12-10T09:30:00Z", "2026-12-10T10:30:00Z"), ev("c", "2026-12-10T11:00:00Z", "2026-12-10T11:30:00Z")],
      "2026-12-10",
    );
    expect(placed.map((p) => [p.event.id, p.startMin, p.lane, p.lanes])).toEqual([
      ["a", 540, 0, 2],
      ["b", 570, 1, 2],
      ["c", 660, 0, 1],
    ]);
  });

  it("only sends you back to a calendar address", () => {
    expect(backTo("/calendar?view=month&date=2026-12-01", "2026-12-10", "saved")).toBe("/calendar?view=month&date=2026-12-01&saved=1");
    expect(backTo("https://evil.example/", "2026-12-10", "saved")).toBe("/calendar?view=week&date=2026-12-10&saved=1");
    expect(backTo("/admin", null, "removed")).toBe("/calendar?removed=1");
  });
});
