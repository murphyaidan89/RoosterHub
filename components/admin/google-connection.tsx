import { disconnectGoogle } from "@/app/(hub)/home/google-actions";
import { TonePill } from "@/components/data/pill";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";

type Summary = {
  configured: boolean;
  connected: boolean;
  accountEmail: string | null;
  connectedAt: string | null;
  calendarEdit: boolean;
  drafts: boolean;
  pdfs: boolean;
};

const NOTICES: Record<string, string> = {
  connected: "Google connected in this browser.",
  cancelled: "Google connection cancelled. Nothing was shared.",
  "missing-scopes": "Google didn't grant Gmail and Calendar. Connect again and leave every box ticked.",
  "not-configured": "Google keys aren't set up on this deployment yet.",
  error: "Something went wrong connecting Google. Please try again.",
};

/** Settings → Integrations: connect, reconnect or disconnect your own Google account. */
export function GoogleConnection({ summary, notice }: { summary: Summary; notice?: string }) {
  const missing = summary.connected && (!summary.calendarEdit || !summary.drafts || !summary.pdfs);
  const allows = [
    ["Read your inbox and calendar on Home", true],
    ["Add and change meetings on Calendar", summary.calendarEdit],
    ["Save approved emails as Gmail drafts", summary.drafts],
    ["Make decks in Google Slides and call sheet PDFs (Drive)", summary.pdfs],
  ] as const;
  return (
    <div className="flex flex-col gap-3 rounded-md border p-3 text-sm" data-testid="google-connection">
      {notice && NOTICES[notice] && (
        <p className="rounded-md bg-muted/40 px-3 py-2" role="status">
          {NOTICES[notice]}
        </p>
      )}
      {summary.connected ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{summary.accountEmail ?? "Your Google account"}</span>
            <span className="text-xs text-muted-foreground">
              connected in this browser{summary.connectedAt ? ` on ${formatDate(summary.connectedAt.slice(0, 10))}` : ""}
            </span>
          </div>
          <ul className="flex flex-col gap-1">
            {allows.map(([label, ok]) => (
              <li key={label} className="flex items-center gap-2">
                <TonePill tone={ok ? "good" : "warn"}>{ok ? "Allowed" : "Not allowed"}</TonePill>
                {label}
              </li>
            ))}
          </ul>
          {missing && <p className="text-muted-foreground">Press Reconnect and tick every box Google shows to allow the rest.</p>}
        </>
      ) : (
        <p className="text-muted-foreground">
          {summary.configured
            ? "Not connected in this browser. Connect to see your own inbox and calendar, save Gmail drafts and make call sheet PDFs."
            : "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel first (steps below)."}
        </p>
      )}
      {summary.configured && (
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant={summary.connected && !missing ? "outline" : "default"}>
            {/* A plain link: the route redirects to Google's consent screen. */}
            <a href="/api/integrations/google/connect" data-testid="google-connect">
              {summary.connected ? "Reconnect Google" : "Connect Google"}
            </a>
          </Button>
          {summary.connected && (
            <form action={disconnectGoogle}>
              <Button type="submit" size="sm" variant="ghost">
                Disconnect
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
