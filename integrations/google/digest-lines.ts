import { dayLabel, formatTime } from "@/lib/dates";
import type { GoogleDay } from "./day";

/**
 * Bullets from the person's own Gmail and Calendar, only when they've
 * connected it and chosen to see it. Sender, subject and a short snippet:
 * enough to rank priorities, never whole emails.
 */
export function googleDigestLines(day: GoogleDay | null | undefined, now = new Date()): string[] {
  if (!day?.live) return [];
  const today = dayLabel(now, now);
  const meetingsToday = day.events.filter((e) => !e.allDay && dayLabel(e.start, now) === today && new Date(e.end) > now);
  const nextMeetings = day.events.filter((e) => !e.allDay && new Date(e.end) > now).slice(0, 3);
  const lines: string[] = [];
  lines.push(
    meetingsToday.length
      ? `Meetings still to come today: ${meetingsToday.map((e) => `${formatTime(e.start)} ${e.title}`).join("; ")}.`
      : nextMeetings.length
        ? `No more meetings today. Next: ${nextMeetings.map((e) => `${dayLabel(e.start, now)} ${formatTime(e.start)} ${e.title}`).join("; ")}.`
        : "No meetings in the calendar this week.",
  );
  if (day.messages.length) {
    const emails = day.messages.map((m) => {
      const snippet = m.snippet.length > 140 ? `${m.snippet.slice(0, 140)}…` : m.snippet;
      return `${m.fromName}: "${m.subject}"${snippet ? ` (${snippet})` : ""}`;
    });
    lines.push(`Emails needing a reply (${day.unread} unread in the inbox): ${emails.join("; ")}.`);
  } else {
    lines.push(`No emails from people waiting on a reply (${day.unread} unread in the inbox).`);
  }
  return lines;
}
