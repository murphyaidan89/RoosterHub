import type { Metadata } from "next";
import Link from "next/link";
import { MapPreview } from "@/components/places/map-preview";
import { notFound } from "next/navigation";
import { AlertTriangle, CloudRain, Sun, Wind } from "lucide-react";

import { checkWeather, draftCallSheet, remakeCallSheetPdf } from "@/app/actions/agents";
import { FileLinks } from "@/components/production/file-links";
import { ReleaseDownloads } from "@/components/production/release-downloads";
import { AiLabel } from "@/components/ai/ai-label";
import { Empty, List, ListRow, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { StatusPill, TonePill } from "@/components/data/pill";
import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { RunningOrder } from "@/components/production/running-order";
import { WorkingTimePanel } from "@/components/production/working-time";
import { getWeatherAdapter } from "@/integrations/weather";
import { formatDate, formatDateTime, formatLongDate } from "@/lib/dates";
import { bookingFields } from "@/lib/field-sets";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { checkDays } from "@/lib/working-time";

export const metadata: Metadata = { title: "Shoot day" };

export default async function ShootDayPage({ params }: { params: Promise<{ id: string }> }) {
  const hub = await staffHub();
  const { id } = await params;
  const shootDays = await hub.load("shootDays");
  const day = shootDays.find((row) => row.id === id);
  if (!day) notFound();
  const names = await lookups(hub);
  const [projects, locations, checks, sheets, confirmations, bookings, kitBookings, equipment, offloads, incidents, shots] = await Promise.all([
    hub.load("projects"),
    hub.load("locations"),
    hub.load("weatherChecks"),
    hub.load("callSheets"),
    hub.load("callSheetConfirmations"),
    hub.load("crewBookings"),
    hub.load("kitBookings"),
    hub.load("equipment"),
    hub.load("offloadLogs"),
    hub.load("incidents"),
    hub.load("shots"),
  ]);
  const project = projects.find((row) => row.id === day.projectId)!;
  const location = locations.find((row) => row.id === day.locationId);
  const place = { name: location?.name ?? day.location, lat: location?.lat ?? 53.35, lng: location?.lng ?? -6.26 };
  const today = new Date().toISOString().slice(0, 10);
  const weather = getWeatherAdapter();
  const forecast = await weather.forecast(place, day.date, today);
  const backup = day.backupDate ? await weather.forecast(place, day.backupDate, today) : null;
  const dayChecks = checks.filter((row) => row.shootDayId === id).sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
  const daySheets = sheets.filter((row) => row.shootDayId === id).sort((a, b) => b.version - a.version);
  const latestSheet = daySheets[0];
  const sheetConfirmations = latestSheet ? confirmations.filter((row) => row.callSheetId === latestSheet.id) : [];
  // Until the call sheet patch has run on the database there are no files.
  const sheetFiles = latestSheet ? (await hub.load("projectFiles").catch(() => [])).filter((row) => row.callSheetId === latestSheet.id).sort((a, b) => a.kind.localeCompare(b.kind)).reverse() : [];
  const dayBookings = bookings.filter((row) => row.shootDayId === id);
  const dayKit = kitBookings.filter((row) => row.shootDayId === id);
  const dayOffloads = offloads.filter((row) => row.shootDayId === id);
  const dayIncidents = incidents.filter((row) => row.shootDayId === id);
  const dayShots = shots.filter((row) => row.projectId === day.projectId && (row.shootDayId === id || row.shootDayId === null));
  // Warnings only: a schedule that breaks a rule still saves.
  const workingTime = checkDays([day], { allDays: shootDays, locations, bookings, crewNames: names.crew }).get(id)!;
  const timeAlerts = workingTime.findings.filter((row) => row.severity !== "info");
  const breach = day.outdoor && (forecast.rainPct > project.rainLimitPct || forecast.windMph > project.windLimitMph);
  const unsafeOffloads = dayOffloads.filter((row) => row.cleared && (row.verifiedCopies < 2 || !row.checksumVerified));
  const equipmentNames = Object.fromEntries(equipment.map((row) => [row.id, row.name]));

  return (
    <PageBody wide>
      <PageHeader
        crumbs={[
          { label: "Production", href: "/production" },
          { label: project.name.split(" · ")[0], href: `/projects/${project.id}?tab=shoots` },
        ]}
        eyebrow={project.name}
        title={`Day ${day.dayNumber} · ${formatLongDate(day.date)}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill set="shootStatus" value={day.status} />
            <StatusPill set="callSheet" value={day.callSheet} />
            <span>
              {day.location} · call {day.callTime}
              {day.wrapTime ? ` · wrap ${day.wrapTime}` : ""} {day.backupDate ? ` · backup ${formatDate(day.backupDate)}` : ""}
            </span>
          </span>
        }
        actions={
          <>
            <ActionButton action={checkWeather.bind(null, id)} label="Check weather now" ai />
            <ActionButton action={draftCallSheet.bind(null, id)} label={latestSheet?.status === "sent" ? "Draft updated call sheet" : "Draft call sheet"} ai variant="default" />
          </>
        }
      />

      {(timeAlerts.length > 0 || unsafeOffloads.length > 0 || breach) && (
        <div className="mb-4 flex flex-col gap-2">
          {breach && (
            <Alert>
              Forecast breaches this project&apos;s limits (rain {forecast.rainPct}% vs {project.rainLimitPct}%, wind {forecast.windMph} vs {project.windLimitMph} mph).{" "}
              {day.backupDate ? "Run a weather check to draft the move to the backup date." : "There's no backup date set."}
            </Alert>
          )}
          {timeAlerts.length > 0 && (
            <Alert>
              Working time: {timeAlerts.map((row) => row.title.charAt(0).toLowerCase() + row.title.slice(1)).join("; ")}.{" "}
              <a href="#working-time" className="underline">
                See the suggested fixes
              </a>{" "}
              (guidance, not legal advice).
            </Alert>
          )}
          {unsafeOffloads.length > 0 && <Alert>{unsafeOffloads.length} card{unsafeOffloads.length === 1 ? " was" : "s were"} cleared without two verified copies. Check the offload log.</Alert>}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Weather" description={forecast.kind === "typical" ? "More than 14 days out: typical weather for the date." : `Forecast for ${place.name}.`}>
          <div className="grid grid-cols-2 gap-3">
            {[{ label: formatDate(day.date), data: forecast }, ...(backup ? [{ label: `Backup ${formatDate(backup.date)}`, data: backup }] : [])].map(({ label, data }) => (
              <div key={label} className="flex flex-col gap-1 rounded-md border p-3 text-sm">
                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                <span className="flex items-center gap-1.5 font-medium">
                  {data.icon === "rain" ? <CloudRain className="size-4 text-info" /> : data.icon === "wind" ? <Wind className="size-4" /> : <Sun className="size-4 text-highlight" />}
                  {data.summary}
                </span>
                <span>
                  {data.tempC}°C · rain {data.rainPct}% · wind {data.windMph} mph
                </span>
                <span className="text-xs text-muted-foreground">
                  Sunrise {data.sunrise} · sunset {data.sunset} · golden hour {data.goldenHour}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">Checks</span>
            <List>
              {dayChecks.slice(0, 4).map((check) => (
                <ListRow
                  key={check.id}
                  title={
                    <span className="flex items-center gap-1.5">
                      {check.window === "manual" ? "Manual check" : `${check.window} check`} <AiLabel />
                    </span>
                  }
                  meta={`${formatDateTime(check.checkedAt)} · ${check.summary}, rain ${check.rainPct}%, wind ${check.windMph} mph. ${check.recommendation}`}
                  aside={<TonePill tone={check.breached ? "bad" : "good"}>{check.breached ? "Over limits" : "Within limits"}</TonePill>}
                />
              ))}
            </List>
            {dayChecks.length === 0 && <Empty>No checks yet. They run automatically 72 and 24 hours before.</Empty>}
          </div>
        </Panel>

        <Panel title="Running order">
          <RunningOrder shootDayId={id} items={day.runningOrder} canEdit />
        </Panel>

        <Panel title="Call sheet" description={latestSheet ? `Version ${latestSheet.version}${latestSheet.sentAt ? `, sent ${formatDateTime(latestSheet.sentAt)}` : ", not sent yet"}` : "Not started."} href="/approvals" hrefLabel="Approvals">
          {latestSheet ? (
            <div className="flex flex-col gap-3 text-sm">
              {latestSheet.notes?.startsWith("CALL SHEET") ? (
                <details className="rounded-md border bg-muted/30 p-3" open={latestSheet.status === "draft"}>
                  <summary className="cursor-pointer text-xs font-medium text-muted-foreground">The call sheet</summary>
                  <pre className="mt-2 max-h-[28rem] overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed">{latestSheet.notes}</pre>
                </details>
              ) : (
                latestSheet.notes && <p className="text-muted-foreground">{latestSheet.notes}</p>
              )}
              {latestSheet.notes?.startsWith("CALL SHEET") && (
                <div className="flex flex-col gap-2 rounded-md border p-3">
                  {sheetFiles.length > 0 ? <FileLinks files={sheetFiles} /> : <span className="text-xs text-muted-foreground">No PDF yet.</span>}
                  <ActionButton action={remakeCallSheetPdf.bind(null, id)} label={sheetFiles.length ? "Make the PDF again" : "Make PDF"} className="self-start" />
                </div>
              )}
              {sheetConfirmations.length > 0 ? (
                <>
                  <span className="text-xs font-medium text-muted-foreground">
                    {sheetConfirmations.filter((row) => row.confirmedAt).length} of {sheetConfirmations.length} confirmed
                  </span>
                  <List>
                    {sheetConfirmations.map((row) => (
                      <ListRow
                        key={row.id}
                        title={row.name}
                        aside={<TonePill tone={row.confirmedAt ? "good" : row.openedAt ? "warn" : "muted"}>{row.confirmedAt ? "Confirmed" : row.openedAt ? "Opened" : "Not opened"}</TonePill>}
                      />
                    ))}
                  </List>
                </>
              ) : (
                <Empty>Confirmations appear once it&apos;s sent.</Empty>
              )}
            </div>
          ) : (
            <Empty>Draft it from the button above. It pulls the running order, crew, location and weather.</Empty>
          )}
        </Panel>
      </div>

      <div className="mt-6 flex flex-col gap-6">
        <div id="working-time" className="scroll-mt-20">
          <WorkingTimePanel check={workingTime} />
        </div>

        <Panel title="Release forms" description="Talent and location releases with this shoot's project, client, date and location filled in. Get them signed on the day.">
          <ReleaseDownloads shootDayId={id} />
        </Panel>
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Crew on the day</h2>
          <TableBlock
            hub={hub}
            table="crewBookings"
            tableKey={`crewBookings:day:${id}`}
            rows={plain(dayBookings)}
            fields={bookingFields(names, false).filter((field) => field.key !== "shootDayId")}
            titleField="role"
            views={["grid", "form"]}
            canCreate
            createLabel="Book crew"
            createDefaults={{ projectId: day.projectId, shootDayId: id, status: "pencil", backup: false }}
            compact
          />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Shot list</h2>
          <TableBlock
            hub={hub}
            table="shots"
            tableKey={`shots:${day.projectId}`}
            rows={plain(dayShots.sort((a, b) => a.number - b.number))}
            fields={inForm(
              [f.num("number", "#", { width: "3rem" }), f.text("description", "Shot", { width: "22rem" }), f.text("place", "Where"), f.text("timeOfDay", "Time of day"), f.tags("aspects", "Aspects"), f.bool("done", "Got it")],
              ["number", "description", "place", "timeOfDay"],
              ["description"],
            )}
            titleField="description"
            views={["grid", "form"]}
            canCreate
            createLabel="Add shot"
            createDefaults={{ projectId: day.projectId, shootDayId: id, number: dayShots.length + 1, aspects: ["9:16"], done: false, deliverableId: null }}
            compact
          />
        </section>

        <div className="grid gap-6 xl:grid-cols-2">
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Kit</h2>
            <TableBlock
              hub={hub}
              table="kitBookings"
              tableKey={`kit:${id}`}
              rows={plain(dayKit)}
              fields={inForm([f.ref("equipmentId", "Kit", equipmentNames), f.text("broughtBy", "Brought by")], ["equipmentId", "broughtBy"], ["equipmentId"])}
              titleField="equipmentId"
              views={["grid", "form"]}
              canCreate
              createLabel="Add kit"
              createDefaults={{ shootDayId: id, projectId: day.projectId }}
              compact
            />
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Offload log</h2>
            <p className="text-xs text-muted-foreground">Two verified copies on separate drives before any card is cleared.</p>
            <TableBlock
              hub={hub}
              table="offloadLogs"
              tableKey={`offload:${id}`}
              rows={plain(dayOffloads)}
              fields={inForm(
                [f.text("card", "Card"), f.text("camera", "Camera"), f.tags("drives", "Drives"), f.num("verifiedCopies", "Verified copies"), f.bool("checksumVerified", "Checksum"), f.bool("cleared", "Card cleared"), f.text("byName", "By")],
                ["card", "camera", "drives", "verifiedCopies", "checksumVerified", "byName"],
                ["card", "camera"],
              )}
              titleField="card"
              views={["grid", "form"]}
              canCreate
              createLabel="Log offload"
              createDefaults={{ shootDayId: id, at: new Date().toISOString(), cleared: false, verifiedCopies: 0, checksumVerified: false, byName: hub.user.fullName }}
              compact
            />
          </section>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Incidents and near misses</h2>
          <TableBlock
            hub={hub}
            table="incidents"
            tableKey={`incidents:${id}`}
            rows={plain(dayIncidents)}
            fields={inForm(
              [f.sel("kind", "Kind", "incidentKind"), f.text("description", "What happened", { width: "22rem" }), f.text("peopleInvolved", "People involved"), f.text("followUp", "Follow-up"), f.bool("closed", "Closed"), f.text("reportedBy", "Reported by")],
              ["kind", "description", "peopleInvolved", "followUp"],
              ["kind", "description"],
            )}
            titleField="description"
            views={["grid", "form"]}
            canCreate
            createLabel="Report incident"
            createDefaults={{ shootDayId: id, closed: false, reportedBy: hub.user.fullName }}
            emptyText="Nothing reported. Log accidents and near misses the same day."
            compact
          />
        </section>

        {location && (
          <Panel title="Location details" href={`https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`} hrefLabel="Directions">
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <span>
                <strong>Address:</strong> {location.address}
              </span>
              {location.reportTo && (
                <span>
                  <strong>Report to:</strong> {location.reportTo}
                </span>
              )}
              {location.parking && (
                <span>
                  <strong>Parking:</strong> {location.parking}
                </span>
              )}
              {location.nearestAe && (
                <span>
                  <strong>Nearest A&amp;E:</strong> {location.nearestAe}
                </span>
              )}
              {location.rules && (
                <span className="sm:col-span-2">
                  <strong>Rules:</strong> {location.rules}
                </span>
              )}
              <Link href={`/production?tab=locations`} className="text-xs text-muted-foreground underline">
                Edit location
              </Link>
            </div>
            <MapPreview place={location} height={220} links={false} className="mt-3" />
          </Panel>
        )}
      </div>
    </PageBody>
  );
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-highlight-soft px-3 py-2 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" /> <span>{children}</span>
    </p>
  );
}
