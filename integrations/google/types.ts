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
  description?: string | null;
  /** Guests' email addresses (not including you). */
  attendees?: string[];
  /** Set for the hub's own entries (shoot days): opens this page in the hub instead of the meeting editor. */
  hubHref?: string;
};

/** What the Calendar page's form sends to add or change a meeting. */
export type CalendarEventInput = {
  title: string;
  /** Local Irish date and time: YYYY-MM-DD and HH:mm. Times are ignored for all-day events. */
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  allDay: boolean;
  location: string;
  description: string;
  attendees: string[];
  /** Add a Google Meet link (live) when creating. */
  addMeet: boolean;
  /** Email the guests about the change (Google sends it). */
  notifyGuests: boolean;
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
  getEvent(id: string): Promise<CalendarEvent | null>;
  createEvent(input: CalendarEventInput): Promise<CalendarEvent>;
  updateEvent(id: string, input: CalendarEventInput): Promise<CalendarEvent>;
  deleteEvent(id: string, notifyGuests: boolean): Promise<void>;
}
