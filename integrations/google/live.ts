import "server-only";

import { z } from "zod";

import { toGoogleTimes } from "./event-input";
import type { CalendarEvent, CalendarEventInput, EmailSummary, GoogleWorkspaceAdapter } from "./types";

/**
 * Real Gmail and Calendar, read-only. Talks to Google's REST APIs with plain
 * fetch (no SDK) using a short-lived access token. Nothing is cached or stored.
 */

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
const CALENDAR = "https://www.googleapis.com/calendar/v3/calendars/primary";

/** Inbox mail from people (not newsletters or notifications) in the last week. */
export const NEEDS_REPLY_QUERY =
  "in:inbox is:unread newer_than:7d -from:me -category:promotions -category:social -category:updates -category:forums";

export class GoogleApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GoogleApiError";
  }
}

async function getJson(url: string, accessToken: string, fetchImpl: typeof fetch): Promise<unknown> {
  return send("GET", url, accessToken, fetchImpl);
}

async function send(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  accessToken: string,
  fetchImpl: typeof fetch,
  body?: unknown,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) throw new GoogleApiError(`Google API ${response.status}`, response.status);
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// --- Calendar ---------------------------------------------------------------

const calendarEventSchema = z.object({
  id: z.string(),
  status: z.string().optional(),
  summary: z.string().optional(),
  htmlLink: z.string().optional(),
  location: z.string().optional(),
  description: z.string().optional(),
  hangoutLink: z.string().optional(),
  start: z.object({ dateTime: z.string().optional(), date: z.string().optional() }).optional(),
  end: z.object({ dateTime: z.string().optional(), date: z.string().optional() }).optional(),
  attendees: z
    .array(
      z.object({ email: z.string().optional(), self: z.boolean().optional(), responseStatus: z.string().optional() }).loose(),
    )
    .optional(),
  conferenceData: z
    .object({
      entryPoints: z.array(z.object({ entryPointType: z.string().optional(), uri: z.string().optional() })).optional(),
    })
    .optional(),
});

const calendarListSchema = z.object({ items: z.array(z.unknown()).optional() });

/** One Calendar API event as a hub event, or null if it can't be shown. */
export function parseCalendarEvent(raw: unknown): CalendarEvent | null {
  const parsed = calendarEventSchema.safeParse(raw);
  if (!parsed.success) return null;
  const e = parsed.data;
  const start = e.start?.dateTime ?? e.start?.date;
  const end = e.end?.dateTime ?? e.end?.date ?? start;
  if (!start || !end) return null;
  const video = e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri;
  return {
    id: e.id,
    title: e.summary?.trim() || "(No title)",
    start,
    end,
    allDay: !e.start?.dateTime,
    location: e.location ?? null,
    meetingLink: e.hangoutLink ?? video ?? null,
    attendeeCount: e.attendees?.length ?? 0,
    attendees: (e.attendees ?? []).filter((a) => !a.self && a.email).map((a) => a.email as string),
    description: e.description ?? null,
    url: e.htmlLink ?? null,
  };
}

/** Turns a Calendar API events list into hub events, dropping cancelled and declined ones. */
export function parseCalendarEvents(body: unknown): CalendarEvent[] {
  const items = calendarListSchema.parse(body).items ?? [];
  const events: CalendarEvent[] = [];
  for (const raw of items) {
    const parsed = calendarEventSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (parsed.data.status === "cancelled") continue;
    if (parsed.data.attendees?.some((a) => a.self && a.responseStatus === "declined")) continue;
    const event = parseCalendarEvent(raw);
    if (event) events.push(event);
  }
  return events;
}

type RawAttendee = { email?: string; self?: boolean; [key: string]: unknown };

/**
 * The body Google Calendar gets for a new or changed event. Guests already on
 * the event keep their replies; you (self) are never removed.
 */
export function eventRequestBody(input: CalendarEventInput, existing?: { attendees?: RawAttendee[]; hasMeet?: boolean }) {
  const wanted = new Set(input.attendees.map((email) => email.toLowerCase()));
  const kept = (existing?.attendees ?? []).filter((a) => a.self || (a.email && wanted.has(a.email.toLowerCase())));
  const keptEmails = new Set(kept.map((a) => a.email?.toLowerCase()));
  const added = input.attendees.filter((email) => !keptEmails.has(email.toLowerCase())).map((email) => ({ email }));
  return {
    summary: input.title,
    location: input.location,
    description: input.description,
    ...toGoogleTimes(input),
    attendees: [...kept, ...added],
    ...(input.addMeet && !existing?.hasMeet
      ? {
          conferenceData: {
            createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } },
          },
        }
      : {}),
  };
}

// --- Gmail ------------------------------------------------------------------

const messageListSchema = z.object({
  messages: z.array(z.object({ id: z.string(), threadId: z.string() })).optional(),
});

const messageSchema = z.object({
  id: z.string(),
  threadId: z.string(),
  snippet: z.string().optional(),
  internalDate: z.string().optional(),
  labelIds: z.array(z.string()).optional(),
  payload: z
    .object({ headers: z.array(z.object({ name: z.string(), value: z.string() })).optional() })
    .optional(),
});

/** Splits a From header such as `"Orla Brennan" <orla@example.com>`. */
export function parseFromHeader(value: string): { name: string; email: string } {
  const match = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (match) {
    const email = match[2].trim();
    return { name: match[1].trim() || email, email };
  }
  const email = value.trim();
  return { name: email, email };
}

/** Gmail returns snippets with HTML entities. */
export function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

export function gmailThreadUrl(threadId: string, accountEmail: string | null): string {
  const account = accountEmail ? `?authuser=${encodeURIComponent(accountEmail)}` : "";
  return `https://mail.google.com/mail/${account}#all/${encodeURIComponent(threadId)}`;
}

export function parseGmailMessage(body: unknown, accountEmail: string | null): EmailSummary {
  const m = messageSchema.parse(body);
  const header = (name: string) =>
    m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
  const from = parseFromHeader(header("From"));
  const received = m.internalDate ? new Date(Number(m.internalDate)) : new Date(header("Date"));
  return {
    id: m.id,
    threadId: m.threadId,
    fromName: from.name,
    fromEmail: from.email,
    subject: header("Subject").trim() || "(No subject)",
    snippet: decodeEntities(m.snippet ?? ""),
    receivedAt: Number.isNaN(received.getTime()) ? new Date(0).toISOString() : received.toISOString(),
    unread: m.labelIds?.includes("UNREAD") ?? false,
    url: gmailThreadUrl(m.threadId, accountEmail),
  };
}

// --- Adapter ----------------------------------------------------------------

export function createLiveGoogleAdapter(accessToken: string, fetchImpl: typeof fetch = fetch): GoogleWorkspaceAdapter {
  let email: Promise<string | null> | undefined;
  const accountEmail = () => {
    email ??= getJson(`${GMAIL}/profile`, accessToken, fetchImpl)
      .then((body) => z.object({ emailAddress: z.string() }).parse(body).emailAddress)
      .catch(() => null);
    return email;
  };

  return {
    source: "live",
    accountEmail,

    async listEvents({ from, to, limit = 20 }) {
      const params = new URLSearchParams({
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: String(limit),
      });
      return parseCalendarEvents(await getJson(`${CALENDAR}/events?${params}`, accessToken, fetchImpl));
    },

    async listMessagesNeedingReply(limit = 3) {
      const params = new URLSearchParams({ q: NEEDS_REPLY_QUERY, maxResults: String(limit) });
      const list = messageListSchema.parse(await getJson(`${GMAIL}/messages?${params}`, accessToken, fetchImpl));
      const ids = (list.messages ?? []).slice(0, limit);
      const address = await accountEmail();
      const metadata = new URLSearchParams([
        ["format", "metadata"],
        ["metadataHeaders", "From"],
        ["metadataHeaders", "Subject"],
        ["metadataHeaders", "Date"],
      ]);
      return Promise.all(
        ids.map(async ({ id }) =>
          parseGmailMessage(await getJson(`${GMAIL}/messages/${id}?${metadata}`, accessToken, fetchImpl), address),
        ),
      );
    },

    async getEvent(id) {
      try {
        return parseCalendarEvent(await getJson(`${CALENDAR}/events/${encodeURIComponent(id)}`, accessToken, fetchImpl));
      } catch (error) {
        if (error instanceof GoogleApiError && (error.status === 404 || error.status === 410)) return null;
        throw error;
      }
    },

    async createEvent(input) {
      const params = new URLSearchParams({ sendUpdates: input.notifyGuests ? "all" : "none", conferenceDataVersion: "1" });
      const created = await send("POST", `${CALENDAR}/events?${params}`, accessToken, fetchImpl, eventRequestBody(input));
      const event = parseCalendarEvent(created);
      if (!event) throw new GoogleApiError("Google didn't return the new meeting", 500);
      return event;
    },

    async updateEvent(id, input) {
      const url = `${CALENDAR}/events/${encodeURIComponent(id)}`;
      const raw = z
        .object({ attendees: z.array(z.object({}).loose()).optional(), hangoutLink: z.string().optional() })
        .loose()
        .parse(await getJson(url, accessToken, fetchImpl)) as { attendees?: RawAttendee[]; hangoutLink?: string };
      const params = new URLSearchParams({ sendUpdates: input.notifyGuests ? "all" : "none", conferenceDataVersion: "1" });
      const body = eventRequestBody(input, { attendees: raw.attendees, hasMeet: Boolean(raw.hangoutLink) });
      const event = parseCalendarEvent(await send("PATCH", `${url}?${params}`, accessToken, fetchImpl, body));
      if (!event) throw new GoogleApiError("Google didn't return the changed meeting", 500);
      return event;
    },

    async deleteEvent(id, notifyGuests) {
      const params = new URLSearchParams({ sendUpdates: notifyGuests ? "all" : "none" });
      await send("DELETE", `${CALENDAR}/events/${encodeURIComponent(id)}?${params}`, accessToken, fetchImpl);
    },

    async inboxStats() {
      const body = await getJson(`${GMAIL}/labels/INBOX`, accessToken, fetchImpl);
      return { unread: z.object({ messagesUnread: z.number().optional() }).parse(body).messagesUnread ?? 0 };
    },
  };
}
