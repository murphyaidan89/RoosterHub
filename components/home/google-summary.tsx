import Link from "next/link";
import { CalendarDays, ExternalLink, Mail, Video } from "lucide-react";

import { disconnectGoogle, setGoogleView } from "@/app/(hub)/home/google-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dayLabel, formatTime } from "@/lib/dates";
import type { CalendarEvent, EmailSummary, GoogleConnection } from "@/integrations/google";
import type { GoogleDay } from "@/integrations/google/day";

const NOTICES: Record<string, string> = {
  connected: "Google connected. Home now shows your own meetings and inbox in this browser.",
  cancelled: "Google connection cancelled. Nothing was shared.",
  "missing-scopes": "Google didn't grant both Gmail and Calendar. Connect again and leave both boxes ticked.",
  "not-configured": "Google keys aren't set up on this deployment yet, so Home shows placeholder meetings and mail.",
  error: "Something went wrong connecting Google. Please try again.",
};

/**
 * Today's meetings and the emails that look like they need a reply. Reads the
 * signed-in person's own Google account when they've connected it, otherwise
 * sample data. Read-only: nothing is stored or sent.
 */
export function GoogleSummary({ day, notice, manageInSettings = false }: { day: GoogleDay; notice?: string; manageInSettings?: boolean }) {
  const { connection, events, messages, unread, failed, live } = day;
  const now = new Date();
  const todayKey = dayLabel(now, now);
  const today = events.filter((e) => dayLabel(e.start, now) === todayKey);
  const next = events.filter((e) => !e.allDay && new Date(e.end) > now).slice(0, 3);
  const message = notice ? NOTICES[notice] : undefined;

  return (
    <section className="flex flex-col gap-4" data-testid="google-summary" aria-label="Your day">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Your day</h2>
          {live ? (
            <Badge variant="success" data-testid="google-source">
              Live · {connection.accountEmail ?? "Google"}
            </Badge>
          ) : (
            <Badge variant="outline" data-testid="google-source">
              Google not connected
            </Badge>
          )}
        </div>
        <GoogleControls connection={connection} manageInSettings={manageInSettings} />
      </div>

      {message && (
        <p className="rounded-md border bg-secondary/40 px-3 py-2 text-sm" role="status">
          {message}
        </p>
      )}
      {!connection.configured && (
        <p className="rounded-md border bg-secondary/40 px-3 py-2 text-sm" role="status" data-testid="google-not-configured">
          This shows sample data because this copy of the hub can&apos;t see the Google keys (<code>GOOGLE_CLIENT_ID</code>{" "}
          and <code>GOOGLE_CLIENT_SECRET</code>). Add them in Vercel for Production and Preview, then redeploy.
        </p>
      )}
      {connection.connected && connection.view === "sample" && !connection.problem && (
        <p className="rounded-md border bg-secondary/40 px-3 py-2 text-sm" role="status">
          Your Google account is connected but hidden. Press <strong>Show my Google</strong> to see it.
        </p>
      )}
      {connection.problem === "reconnect" && (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" role="status">
          Google has asked you to sign in again (it does this every 7 days while the Google app is in testing). Press
          {manageInSettings ? " Reconnect in Settings." : " Reconnect Google."}
        </p>
      )}
      {(failed || connection.problem === "unavailable") && (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" role="status">
          Couldn&apos;t reach Google just now, so this shows sample data. Try again in a minute.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden /> Meetings
            </CardTitle>
            <CardDescription>
              {today.length === 0
                ? "Nothing in the calendar today."
                : `${today.length} today. Next up below.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {next.length === 0 ? (
              <p className="text-sm text-muted-foreground">No more meetings this week.</p>
            ) : (
              <ul className="flex flex-col divide-y" data-testid="google-meetings">
                {next.map((event) => (
                  <MeetingRow key={event.id} event={event} now={now} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="size-4 text-muted-foreground" aria-hidden /> Messages needing a reply
            </CardTitle>
            <CardDescription>{unread} unread in your inbox. Newest unread from people, last 7 days.</CardDescription>
          </CardHeader>
          <CardContent>
            {messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>
            ) : (
              <ul className="flex flex-col divide-y" data-testid="google-messages">
                {messages.map((m) => (
                  <MessageRow key={m.id} message={m} now={now} live={live} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

/**
 * Leadership connects Google on Settings → Integrations; Home and Calendar
 * only link there. Others can't open Settings, so they connect from here.
 */
export function GoogleControls({ connection, manageInSettings = false }: { connection: GoogleConnection; manageInSettings?: boolean }) {
  if (!connection.configured) return null;
  if (manageInSettings && (!connection.connected || connection.problem === "reconnect")) {
    return (
      <Button asChild size="sm" variant="outline">
        <Link href="/admin?tab=integrations" data-testid="google-settings">
          {connection.problem === "reconnect" ? "Reconnect in Settings" : "Connect in Settings"}
        </Link>
      </Button>
    );
  }
  if (!connection.connected || connection.problem === "reconnect") {
    return (
      <Button asChild size="sm" variant="outline">
        {/* A plain link: the route redirects to Google's consent screen. */}
        <a href="/api/integrations/google/connect?return=home" data-testid="google-connect">
          {connection.problem === "reconnect" ? "Reconnect Google" : "Connect Google"}
        </a>
      </Button>
    );
  }
  const other = connection.view === "live" ? "sample" : "live";
  return (
    <div className="flex items-center gap-2">
      <form action={setGoogleView.bind(null, other)}>
        <Button size="sm" variant="outline" type="submit" data-testid="google-toggle">
          {other === "sample" ? "Show placeholders" : "Show my Google"}
        </Button>
      </form>
      {manageInSettings ? (
        <Button asChild size="sm" variant="ghost">
          <Link href="/admin?tab=integrations" data-testid="google-settings">
            Google settings
          </Link>
        </Button>
      ) : (
        <form action={disconnectGoogle}>
          <Button size="sm" variant="ghost" type="submit">
            Disconnect
          </Button>
        </form>
      )}
    </div>
  );
}

function MeetingRow({ event, now }: { event: CalendarEvent; now: Date }) {
  const when = event.allDay
    ? `${dayLabel(event.start, now)} · all day`
    : `${dayLabel(event.start, now)} · ${formatTime(event.start)}–${formatTime(event.end)}`;
  return (
    <li className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{event.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {when}
          {event.location ? ` · ${event.location}` : ""}
        </p>
      </div>
      {event.meetingLink && (
        <a
          href={event.meetingLink}
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <Video className="size-3.5" aria-hidden /> Join
        </a>
      )}
    </li>
  );
}

function MessageRow({ message, now, live }: { message: EmailSummary; now: Date; live: boolean }) {
  const received = `${dayLabel(message.receivedAt, now)} ${formatTime(message.receivedAt)}`;
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <p className="truncate text-sm font-medium">{message.fromName}</p>
        <span className="shrink-0 text-xs text-muted-foreground">{received}</span>
      </div>
      <p className="truncate text-sm">{message.subject}</p>
      <p className="line-clamp-2 text-xs text-muted-foreground">{message.snippet}</p>
    </>
  );
  return (
    <li className="py-2.5 first:pt-0 last:pb-0">
      {live ? (
        <a href={message.url} target="_blank" rel="noreferrer" className="group block">
          {body}
          <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground group-hover:text-foreground">
            Open in Gmail <ExternalLink className="size-3" aria-hidden />
          </span>
        </a>
      ) : (
        body
      )}
    </li>
  );
}
