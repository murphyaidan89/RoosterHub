import { dublinInstant, addDays } from "./event-input";
import type { CalendarEvent, CalendarEventInput, EmailSummary, GoogleWorkspaceAdapter } from "./types";

/**
 * Canned Gmail and Calendar data so the demo runs with no Google keys.
 * Times are relative to "now", so the Home page always looks current.
 * Every name and address is fictional.
 */

const HOUR = 60 * 60 * 1000;

function at(base: Date, hoursFromStartOfDay: number): string {
  const day = new Date(base);
  day.setUTCHours(0, 0, 0, 0);
  return new Date(day.getTime() + hoursFromStartOfDay * HOUR).toISOString();
}

export function mockEvents(now = new Date()): CalendarEvent[] {
  const tomorrow = new Date(now.getTime() + 24 * HOUR);
  const event = (
    id: string,
    title: string,
    start: string,
    hours: number,
    extra: Partial<CalendarEvent> = {},
  ): CalendarEvent => ({
    id,
    title,
    start,
    end: new Date(new Date(start).getTime() + hours * HOUR).toISOString(),
    allDay: false,
    location: null,
    meetingLink: null,
    attendeeCount: 2,
    url: null,
    ...extra,
  });
  return [
    event("mock-1", "Production stand-up", at(now, 9), 0.5, { attendeeCount: 6, meetingLink: "https://meet.example/standup" }),
    event("mock-2", "Kilbrannagh G&CC: shot list review", at(now, 11), 1, {
      attendeeCount: 4,
      meetingLink: "https://meet.example/kilbrannagh",
    }),
    event("mock-3", "Edit review: Harbour Hotel teaser v2", at(now, 14.5), 0.75, { attendeeCount: 3 }),
    event("mock-4", "Recce: Glenmore Links", at(tomorrow, 8), 4, {
      location: "Glenmore Links, Co. Wicklow",
      attendeeCount: 2,
    }),
    event("mock-5", "Pitch call: Atlantic Racing Festival", at(tomorrow, 15), 1, {
      attendeeCount: 5,
      meetingLink: "https://meet.example/atlantic",
    }),
    event("mock-6", "Finance catch-up", at(new Date(now.getTime() + 2 * 24 * HOUR), 10), 0.5, { attendeeCount: 2 }),
    event("mock-7", "Shoot day: Kilbrannagh G&CC", at(new Date(now.getTime() + 3 * 24 * HOUR), 6.5), 10, {
      location: "Kilbrannagh Golf & Country Club",
      attendeeCount: 7,
    }),
    event("mock-8", "Weekly wrap", at(new Date(now.getTime() + 4 * 24 * HOUR), 16), 0.5, {
      attendeeCount: 8,
      meetingLink: "https://meet.example/wrap",
    }),
  ];
}

/**
 * The sample calendar's own copy, so adding, editing and removing meetings
 * works in the demo. Shared by everyone on this server and reset when it
 * restarts; it never touches a real calendar.
 */
let sampleCalendar: CalendarEvent[] | null = null;
let sampleCounter = 0;

function sampleStore(): CalendarEvent[] {
  sampleCalendar ??= mockEvents();
  return sampleCalendar;
}

export function resetSampleCalendar() {
  sampleCalendar = null;
}

function fromInput(id: string, input: CalendarEventInput): CalendarEvent {
  const start = input.allDay ? input.startDate : dublinInstant(input.startDate, input.startTime).toISOString();
  const end = input.allDay ? addDays(input.endDate, 1) : dublinInstant(input.endDate, input.endTime).toISOString();
  return {
    id,
    title: input.title,
    start,
    end,
    allDay: input.allDay,
    location: input.location || null,
    meetingLink: input.addMeet ? `https://meet.example/${id}` : null,
    attendeeCount: input.attendees.length,
    attendees: input.attendees,
    description: input.description || null,
    url: null,
  };
}

export function mockMessages(now = new Date()): EmailSummary[] {
  const message = (
    id: string,
    fromName: string,
    fromEmail: string,
    subject: string,
    snippet: string,
    hoursAgo: number,
  ): EmailSummary => ({
    id,
    threadId: id,
    fromName,
    fromEmail,
    subject,
    snippet,
    receivedAt: new Date(now.getTime() - hoursAgo * HOUR).toISOString(),
    unread: true,
    url: "#",
  });
  return [
    message(
      "mock-m1",
      "Orla Brennan",
      "orla@kilbrannagh.example",
      "Re: Albatross package, drone permissions",
      "Hi both, the committee is happy with the 14th and 18th for drone shots, but can you confirm insurance before Friday?",
      2,
    ),
    message(
      "mock-m2",
      "Declan Hayes",
      "declan.hayes@crew.example",
      "Availability 14–16 Jan",
      "I'm pencilled for another job on the 15th. Can you confirm the Glenmore dates so I can release one of them?",
      5,
    ),
    message(
      "mock-m3",
      "Harbour Hotel Group",
      "marketing@harbourhotel.example",
      "Teaser v2 feedback",
      "Love the opening. Two small notes on the logo lock-up and the music fade at the end. Can we see v3 on Thursday?",
      20,
    ),
  ];
}

export const mockGoogleAdapter: GoogleWorkspaceAdapter = {
  source: "mock",
  async accountEmail() {
    return null;
  },
  async listEvents({ from, to, limit = 20 }) {
    return sampleStore()
      .filter((e) => new Date(e.end) >= from && new Date(e.start) <= to)
      .sort((a, b) => a.start.localeCompare(b.start))
      .slice(0, limit);
  },
  async getEvent(id) {
    return sampleStore().find((e) => e.id === id) ?? null;
  },
  async createEvent(input) {
    sampleCounter += 1;
    const created = fromInput(`sample-${Date.now().toString(36)}${sampleCounter}`, input);
    sampleStore().push(created);
    return created;
  },
  async updateEvent(id, input) {
    const store = sampleStore();
    const index = store.findIndex((e) => e.id === id);
    if (index < 0) throw new Error("That meeting isn't in the calendar any more.");
    const existing = store[index];
    const updated = { ...fromInput(id, input), meetingLink: input.addMeet ? existing.meetingLink ?? `https://meet.example/${id}` : existing.meetingLink };
    store[index] = updated;
    return updated;
  },
  async deleteEvent(id) {
    sampleCalendar = sampleStore().filter((e) => e.id !== id);
  },
  async listMessagesNeedingReply(limit = 3) {
    return mockMessages().slice(0, limit);
  },
  async inboxStats() {
    return { unread: 12 };
  },
};
