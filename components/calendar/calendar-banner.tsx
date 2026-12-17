import { Badge } from "@/components/ui/badge";
import { GoogleControls } from "@/components/home/google-summary";
import type { GoogleConnection } from "@/integrations/google";

/** Says whose calendar this is, and what to press to change it. */
export function CalendarBanner({ connection, live, manageInSettings = false }: { connection: GoogleConnection; live: boolean; manageInSettings?: boolean }) {
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {live ? (
          <Badge variant="success" data-testid="calendar-source">
            Live · {connection.accountEmail ?? "Google Calendar"}
          </Badge>
        ) : (
          <Badge variant="outline" data-testid="calendar-source">
            Sample calendar
          </Badge>
        )}
        <GoogleControls connection={connection} manageInSettings={manageInSettings} />
      </div>
      {!live && (
        <p className="rounded-md border bg-secondary/40 px-3 py-2 text-sm" role="status">
          {connection.configured
            ? connection.connected
              ? "Your Google Calendar is connected but hidden. Press Show my Google to see it."
              : manageInSettings
                ? "This is a sample calendar. Connect Google in Settings → Integrations to see and manage your own."
                : "This is a sample calendar. Press Connect Google to see and manage your own."
            : "This is a sample calendar, because this copy of the hub can't see the Google keys."}{" "}
          Changes here are only for the demo and reset when the hub restarts.
        </p>
      )}
      {live && !connection.canEditCalendar && (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" role="status">
          Your Google connection can only read the calendar. {manageInSettings ? <>In Settings → Integrations press <strong>Reconnect Google</strong></> : <>Press <strong>Disconnect</strong>, then <strong>Connect Google</strong> again</>}{" "}
          and allow calendar access, to add, change and remove meetings here.
        </p>
      )}
      {connection.problem === "reconnect" && (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" role="status">
          Google has asked you to sign in again. Press Reconnect Google.
        </p>
      )}
    </div>
  );
}
