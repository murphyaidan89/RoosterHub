import "server-only";

import { cache } from "react";

import type { SessionUser } from "@/lib/auth/session";
import { startOfDublinDay } from "@/lib/dates";
import { getGoogleWorkspace, type GoogleConnection } from "./index";
import type { CalendarEvent, EmailSummary } from "./types";

/** One person's day from Google: what Home's "Your day" card and the digest read. */
export type GoogleDay = {
  connection: GoogleConnection;
  /** True when this is the person's real account (not sample data). */
  live: boolean;
  /** Today plus the next seven days, earliest first. */
  events: CalendarEvent[];
  messages: EmailSummary[];
  unread: number;
  /** Google didn't answer; the lists are empty. */
  failed: boolean;
};

/** Reads once per request, so the card and the digest share the same calls. */
export const loadGoogleDay = cache(async (user: SessionUser): Promise<GoogleDay> => {
  const { adapter, connection } = await getGoogleWorkspace(user);
  const from = startOfDublinDay(new Date());
  const to = new Date(from.getTime() + 8 * 24 * 60 * 60 * 1000);
  try {
    const [events, messages, stats] = await Promise.all([
      adapter.listEvents({ from, to, limit: 25 }),
      adapter.listMessagesNeedingReply(3),
      adapter.inboxStats(),
    ]);
    return { connection, live: adapter.source === "live", events, messages, unread: stats.unread, failed: false };
  } catch {
    return { connection, live: false, events: [], messages: [], unread: 0, failed: true };
  }
});
