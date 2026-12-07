import { formatDayDate } from "@/lib/dates";
import type { UpcomingShoot } from "@/lib/dashboards/shared";
import { Empty, List, ListRow, Pill, WeatherPill } from "./parts";

const CALL_SHEET: Record<UpcomingShoot["callSheet"], { label: string; tone: "good" | "warn" | "muted" }> = {
  sent: { label: "Call sheet sent", tone: "good" },
  draft: { label: "Call sheet in draft", tone: "warn" },
  not_started: { label: "No call sheet yet", tone: "muted" },
};

/** Staff view of the next shoot days. */
export function UpcomingShootsList({ shoots }: { shoots: UpcomingShoot[] }) {
  if (!shoots.length) return <Empty>No shoots in the next fortnight.</Empty>;
  return (
    <List>
      {shoots.map((shoot) => (
        <ListRow
          key={shoot.id}
          testId="upcoming-shoot"
          title={shoot.projectName}
          meta={
            <span className="flex flex-col gap-1">
              <span>
                {formatDayDate(shoot.date)} · call {shoot.callTime} · {shoot.location}
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <WeatherPill risk={shoot.weatherRisk} />
                {shoot.backupDate && <span>Backup {formatDayDate(shoot.backupDate)}</span>}
              </span>
            </span>
          }
          aside={
            <>
              <span className="tabular-nums">
                {shoot.crewConfirmed}/{shoot.crewBooked} crew
              </span>
              <Pill tone={CALL_SHEET[shoot.callSheet].tone}>{CALL_SHEET[shoot.callSheet].label}</Pill>
            </>
          }
        />
      ))}
    </List>
  );
}
