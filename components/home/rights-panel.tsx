import Link from "next/link";

import { Panel } from "@/components/dashboard/parts";
import { formatDate } from "@/lib/dates";
import { daysLeftLabel, type RightsItem } from "@/lib/rights";
import { cn } from "@/lib/utils";

/** Home: music, footage and usage rights ending in the next 60 days. Team only. */
export function RightsPanel({ items, projectName }: { items: RightsItem[]; projectName: Record<string, string> }) {
  if (!items.length) return null;
  return (
    <Panel title="Usage rights ending soon" description="Music, stock and footage licences, and clients' usage buyouts, in the next 60 days. Only the team sees this." testId="rights-panel">
      <ul className="flex flex-col divide-y text-sm">
        {items.slice(0, 8).map((item) => (
          <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
            <span className="min-w-0">
              <Link href={item.href} className="font-medium hover:underline">
                {item.asset}
              </Link>
              <span className="block text-xs text-muted-foreground">
                {item.kind === "buyout" ? "Usage buyout" : "Licence"} · {item.detail}
                {item.projectId && projectName[item.projectId] ? ` · ${projectName[item.projectId]}` : ""}
              </span>
            </span>
            <span className={cn("shrink-0 text-xs", item.daysLeft < 0 ? "text-destructive" : item.daysLeft <= 14 ? "text-warning" : "text-muted-foreground")}>
              {daysLeftLabel(item.daysLeft)} · {formatDate(item.expires)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
