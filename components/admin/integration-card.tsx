import { ExternalLink } from "lucide-react";

import { disconnectService } from "@/app/actions/integrations";
import { TonePill } from "@/components/data/pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { IntegrationEntry } from "@/lib/integrations/catalog";

const STATE = {
  live: { tone: "good", label: "Live" },
  ready: { tone: "info", label: "Ready to connect" },
  off: { tone: "muted", label: "Not set up" },
  planned: { tone: "neutral", label: "Coming later" },
} as const;

/** One outside service on Settings → Integrations: status, connect button and setup steps. */
export function IntegrationCard({ entry, children }: { entry: IntegrationEntry; children?: React.ReactNode }) {
  const state = STATE[entry.state];
  return (
    <Card className="flex flex-col gap-3 p-5" data-testid={`integration-${entry.key}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{entry.name}</h3>
        <TonePill tone={state.tone}>{state.label}</TonePill>
      </div>
      <p className="text-sm text-muted-foreground">{entry.purpose}</p>
      <p className="text-sm">{entry.detail}</p>
      <p className="text-xs text-muted-foreground">{entry.cost}</p>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        {entry.connectHref && (
          <Button asChild size="sm" variant={entry.state === "live" ? "outline" : "default"}>
            <a href={entry.connectHref}>{entry.state === "live" ? "Reconnect" : "Connect"}</a>
          </Button>
        )}
        {entry.canDisconnect && (
          <form action={disconnectService.bind(null, entry.canDisconnect)}>
            <Button type="submit" size="sm" variant="ghost">
              Disconnect
            </Button>
          </form>
        )}
        {entry.signupUrl && entry.state !== "planned" && (
          <Button asChild size="sm" variant="ghost">
            <a href={entry.signupUrl} target="_blank" rel="noreferrer">
              Open {new URL(entry.signupUrl).hostname.replace(/^www\./, "")} <ExternalLink className="size-3" />
            </a>
          </Button>
        )}
      </div>
      {entry.state !== "live" && entry.state !== "planned" && entry.steps.length > 0 && (
        <details className="rounded-md border bg-muted/30 p-3 text-sm">
          <summary className="cursor-pointer font-medium">How to set it up</summary>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5">
            {entry.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {entry.envKeys.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Settings to add in Vercel: <span className="font-mono">{entry.envKeys.join(", ")}</span>. Keys go only in Vercel, never in the hub or in a chat.
            </p>
          )}
        </details>
      )}
    </Card>
  );
}
