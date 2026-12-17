import type { Metadata } from "next";

import { confirmCallSheet, respondToHold } from "@/app/actions/portal";
import { FreelancerDashboard } from "@/components/dashboard/freelancer-dashboard";
import { DashboardHeader, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { formatDayDate } from "@/lib/dates";
import { getFreelancerDashboard } from "@/lib/dashboards/freelancer";
import { getDataSource } from "@/lib/data";
import { anyHub } from "@/lib/hub";
import { crewContext } from "@/lib/portal";

export const metadata: Metadata = { title: "My jobs" };

/** Crew portal home: holds to answer, call sheets to confirm, then bookings and invoices. */
export default async function Page() {
  const hub = await anyHub();
  const { user } = hub;
  const data = await getFreelancerDashboard(getDataSource(), { id: user.id, role: user.role });
  const { mine, dayOf, projectOf } = await crewContext(hub);
  const [sheets, confirmations] = await Promise.all([hub.load("callSheets"), hub.load("callSheetConfirmations")]);
  const holds = mine.filter((row) => row.status === "pencil");
  const toConfirm = confirmations.filter((row) => !row.confirmedAt);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
      <DashboardHeader firstName={user.fullName.split(" ")[0]} subtitle={user.title} />
      <h1 className="mb-4 text-lg font-semibold tracking-tight">My jobs</h1>
      {(holds.length > 0 || toConfirm.length > 0) && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {holds.length > 0 && (
            <Panel title="Holds to answer" description="We've pencilled you in. Let us know either way.">
              <ul className="flex flex-col divide-y">
                {holds.map((row) => {
                  const day = dayOf.get(row.shootDayId);
                  return (
                    <li key={row.id} className="flex flex-col gap-2 py-3 text-sm">
                      <span>
                        <span className="font-medium">{projectOf.get(row.projectId)?.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {row.role} · {row.backup && day?.backupDate ? `backup date ${formatDayDate(day.backupDate)} (if ${formatDayDate(day.date)} moves)` : day ? formatDayDate(day.date) : ""} · {day?.location}
                          {row.backup && !day?.backupDate ? " · backup date" : ""}
                          {row.holdExpires ? ` · hold until ${formatDayDate(row.holdExpires)}` : ""}
                        </span>
                      </span>
                      <div className="flex gap-2">
                        <ActionButton action={respondToHold.bind(null, row.id, true)} label="Confirm" variant="default" />
                        <ActionButton action={respondToHold.bind(null, row.id, false)} label="Can't make it" />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          {toConfirm.length > 0 && (
            <Panel title="Call sheets to confirm" description="Open the shoot-day deck for the full details." href="/portal/crew/deck" hrefLabel="Shoot-day deck">
              <ul className="flex flex-col divide-y">
                {toConfirm.map((row) => {
                  const sheet = sheets.find((s) => s.id === row.callSheetId);
                  const day = sheet ? dayOf.get(sheet.shootDayId) : undefined;
                  return (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <span>
                        <span className="font-medium">{day ? `${day.location}, ${formatDayDate(day.date)}` : "Call sheet"}</span>
                        <span className="block text-xs text-muted-foreground">
                          Version {sheet?.version} · call {day?.callTime}
                        </span>
                      </span>
                      {sheet?.notes?.startsWith("CALL SHEET") && (
                        <details className="basis-full">
                          <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Read the call sheet</summary>
                          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed">{sheet.notes}</pre>
                        </details>
                      )}
                      <ActionButton action={confirmCallSheet.bind(null, row.id)} label="I've read it" variant="default" />
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </div>
      )}
      <FreelancerDashboard data={data} />
    </div>
  );
}
