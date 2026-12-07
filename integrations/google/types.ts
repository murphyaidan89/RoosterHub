/**
 * Shapes the hub reads from Google Workspace. Both the live adapter and the
 * mock return exactly these, so the UI never knows which one it is talking to.
 * Nothing here is stored: it is read on request and shown to the person who
 * connected the account.
 */

export type CalendarEvent = {
  id: string;
  title: string;
  /** ISO date-time, or an ISO date (YYYY-MM-DD) for all-day events. */
  start: string;
  end: string;
  allDay: boolean;
  location: string | null;
  /** Google Meet or other video link, if any. */
  meetingLink: string | null;
  attendeeCount: number;
  /** Link to open the event in Google Calendar. */
  url: string | null;
};

export type EmailSummary = {
  id: string;
  threadId: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  unread: boolean;
  /** Link to open the thread in Gmail. */
  url: string;
};

export type InboxStats = {
  unread: number;
};

export type GoogleSource = "mock" | "live";

/** Read-only access to one person's Gmail and Calendar. */
export interface GoogleWorkspaceAdapter {
  readonly source: GoogleSource;
  /** The connected Google address (live), or null for the mock. */
  accountEmail(): Promise<string | null>;
  /** Events from `from` to `to`, earliest first. */
  listEvents(range: { from: Date; to: Date; limit?: number }): Promise<CalendarEvent[]>;
  /** Recent inbox messages that look like they need a reply, newest first. */
  listMessagesNeedingReply(limit?: number): Promise<EmailSummary[]>;
  inboxStats(): Promise<InboxStats>;
}
