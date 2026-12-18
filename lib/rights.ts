/**
 * Usage rights reminders (Aidan, 18/12/2026): music and footage licences and
 * clients' usage buyouts that end soon. Team only: never shown to clients.
 * Buyouts carry a renewal fee, so they're Leadership's; licences are the team's.
 */
export type RightsItem = {
  id: string;
  kind: "licence" | "buyout";
  asset: string;
  detail: string;
  expires: string;
  daysLeft: number;
  projectId: string | null;
  clientId: string | null;
  href: string;
};

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

export function rightsEndingSoon(
  input: {
    licences: { id: string; projectId: string | null; asset: string; source: string; kind: string; territories: string; expires: string | null }[];
    buyouts: { id: string; clientId: string; asset: string; media: string; territory: string; expires: string; status: string }[];
  },
  today: string,
  withinDays = 60,
): RightsItem[] {
  const items: RightsItem[] = [
    ...input.licences
      .filter((row) => row.expires)
      .map((row) => ({
        id: row.id,
        kind: "licence" as const,
        asset: row.asset,
        detail: `${row.kind} from ${row.source} · ${row.territories}`,
        expires: row.expires!,
        daysLeft: daysBetween(today, row.expires!),
        projectId: row.projectId,
        clientId: null,
        href: "/footage?tab=licences",
      })),
    ...input.buyouts
      .filter((row) => row.status !== "renewed")
      .map((row) => ({
        id: row.id,
        kind: "buyout" as const,
        asset: row.asset,
        detail: `${row.media} · ${row.territory}`,
        expires: row.expires,
        daysLeft: daysBetween(today, row.expires),
        projectId: null,
        clientId: row.clientId,
        href: "/finance?tab=buyouts",
      })),
  ];
  return items.filter((item) => item.daysLeft <= withinDays && item.daysLeft >= -30).sort((a, b) => a.daysLeft - b.daysLeft);
}

export function daysLeftLabel(days: number): string {
  if (days < 0) return `ended ${-days} day${days === -1 ? "" : "s"} ago`;
  if (days === 0) return "ends today";
  return `ends in ${days} day${days === 1 ? "" : "s"}`;
}
