import type { Metadata } from "next";
import { readableSummary } from "@/lib/activity/summary";
import Link from "next/link";
import { MapPreview } from "@/components/places/map-preview";
import { FileLinks } from "@/components/production/file-links";
import { notFound } from "next/navigation";
import { ExternalLink, FolderOpen } from "lucide-react";

import { createProjectDriveFolder } from "@/app/actions/project-files";
import { archiveProject, deleteProject } from "@/app/actions/projects";
import { JourneyStrip } from "@/components/projects/journey-strip";
import { WrapReport } from "@/components/projects/wrap-report";
import { SignaturesPanel } from "@/components/projects/signatures-panel";
import { projectJourney, type JourneyInput } from "@/lib/projects/journey";
import { AttachFiles } from "@/components/projects/attach-files";
import { ProjectCode } from "@/components/projects/project-code";
import { driveStatus, driveStatusHint } from "@/integrations/google/drive";

import { draftDeck } from "@/app/actions/agents";
import { CrewSearch } from "@/components/crew/crew-search";
import { ReleaseDownloads } from "@/components/production/release-downloads";
import { Meter, Panel, StatTile, StatRow, List, ListRow, Empty } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { StatusPill, TonePill } from "@/components/data/pill";
import { RecordFields } from "@/components/data/record-fields";
import { TableBlock } from "@/components/data/table-block";
import { DeckView } from "@/components/deck/deck-view";
import { DeckDecks } from "@/components/slides/slides-tab";
import { EditableTitle } from "@/components/page/editable-title";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { loadSearches } from "@/lib/crew/searches";
import { formatDate, formatDateTime, isoInDays } from "@/lib/dates";
import { loadDeck } from "@/lib/deck/load";
import { bookingFields, deliverableFields, shootDayFields, taskFields } from "@/lib/field-sets";
import { f, inForm } from "@/lib/fields";
import { creatableTablesFor, lookups, plain, staffHub } from "@/lib/hub";
import { optionLabel, tierName } from "@/lib/labels";
import { formatMoneyWhole, type Currency } from "@/lib/money";
import { BudgetSheet } from "@/components/budget/budget-sheet";
import { budgetSheetReady } from "@/lib/budget/ready";
import { settleLegacyBudgetSheets } from "@/lib/budget/sync";
import { getStore } from "@/lib/db";
import type { BudgetLine, ProjectFinancials } from "@/lib/db/types";
import { getMondayAdapter, type MondayItem } from "@/integrations/monday";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  const projects = await hub.load("projects");
  const project = projects.find((row) => row.id === id);
  if (!project) notFound();
  // Older projects' budget sheets have no fee yet: settle them before reading figures.
  await settleLegacyBudgetSheets(getStore(), hub.actor).catch(() => 0);
  const names = await lookups(hub);
  const drive = tab === "files" || !project.driveUrl ? await driveStatus(hub.user) : null;
  const canMakeFolder = drive === "ready" || drive === "sample";
  const [tasks, shootDays, deliverables, bookings, financials, budgetLines, locations, activity, briefs, reviewRounds] = await Promise.all([
    hub.load("tasks"),
    hub.load("shootDays"),
    hub.load("deliverables"),
    hub.load("crewBookings"),
    hub.load("projectFinancials"),
    hub.load("budgetLines"),
    hub.load("locations"),
    hub.load("activityLog"),
    hub.load("briefs"),
    hub.load("reviewRounds"),
  ]);
  // Until the project-links patch has run on the database, the tab just shows no links.
  const links = (await hub.load("projectLinks").catch(() => [])).filter((row) => row.projectId === id);
  // Call sheet PDFs the hub made; empty until the call sheet patch has run.
  const files = (await hub.load("projectFiles").catch(() => [])).filter((row) => row.projectId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const callSheetFiles = files.filter((row) => row.kind === "call_sheet_pdf" || row.kind === "call_sheet_docx");
  const attached = files.filter((row) => !callSheetFiles.includes(row));
  const mine = <T extends { projectId: string }>(rows: T[]) => rows.filter((row) => row.projectId === id);
  const projectTasks = mine(tasks);
  const days = mine(shootDays).sort((a, b) => a.date.localeCompare(b.date));
  const dels = mine(deliverables);
  const projectBookings = mine(bookings);
  const fin = financials.find((row) => row.projectId === id);
  const location = locations.find((row) => row.id === project.locationId);
  const clientCurrency = (await hub.load("clients")).find((row) => row.id === project.clientId)?.currency ?? "EUR";
  const today = new Date().toISOString().slice(0, 10);
  const openTasks = projectTasks.filter((row) => row.status !== "done");
  const lateTasks = openTasks.filter((row) => row.due && row.due < today);
  const nextShoot = days.find((row) => row.date >= today);
  const delivered = dels.filter((row) => row.status === "delivered" || row.status === "approved").length;
  const brief = briefs.find((row) => row.projectId === id);
  const base = `/projects/${id}`;
  const monday = project.mondayId ? await mondayItem(project.mondayId) : null;

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "tasks", label: "Tasks", count: openTasks.length },
    { id: "deck", label: "Decks" },
    { id: "shoots", label: "Shoot days", count: days.length },
    { id: "crew", label: "Crew" },
    { id: "deliverables", label: "Deliverables", count: dels.length },
    { id: "files", label: "Files & links", count: links.length + files.length },
    ...(hub.isLeadership ? [{ id: "budget", label: "Budget" }] : []),
    { id: "wrap", label: "Wrap report" },
    { id: "activity", label: "Activity" },
  ];

  return (
    <PageBody wide>
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }]}
        eyebrow={`${names.clients[project.clientId] ?? ""} · ${optionLabel("template", project.template)}${project.tier ? ` · ${tierName(project.template, project.tier)}` : ""}`}
        title={<EditableTitle table="projects" id={project.id} field="name" value={project.name} canEdit={hub.isStaff} label="project name" />}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {project.code && <ProjectCode code={project.code} />}
            {project.archivedAt && <TonePill tone="muted">Archived</TonePill>}
            <StatusPill set="projectStage" value={project.stage} />
            {project.health && <StatusPill set="health" value={project.health} />}
            <span>
              {formatDate(project.startDate)} to {formatDate(project.endDate)} · Producer {names.people[project.producerId ?? ""] ?? "unassigned"} · Next: {project.nextMilestone}
            </span>
          </span>
        }
        actions={
          <>
            {project.driveUrl ? (
              <Button asChild size="sm" variant="outline">
                <a href={project.driveUrl} target="_blank" rel="noreferrer" data-testid="drive-folder-link">
                  Drive <ExternalLink className="size-3" />
                </a>
              </Button>
            ) : (
              canMakeFolder && <ActionButton action={createProjectDriveFolder.bind(null, project.id)} label="Make Drive folder" />
            )}
            {monday?.item?.url && (
              <Button asChild size="sm" variant="outline">
                <a href={monday.item.url} target="_blank" rel="noreferrer">
                  Monday <ExternalLink className="size-3" />
                </a>
              </Button>
            )}
            {project.frameioUrl && (
              <Button asChild size="sm" variant="outline">
                <a href={project.frameioUrl} target="_blank" rel="noreferrer">
                  Frame.io <ExternalLink className="size-3" />
                </a>
              </Button>
            )}
            {hub.isLeadership &&
              (project.archivedAt ? (
                <>
                  <ActionButton action={archiveProject.bind(null, project.id, false)} label="Restore project" />
                  <ActionButton
                    action={deleteProject.bind(null, project.id)}
                    label="Delete for good"
                    variant="ghost"
                    then="/projects?tab=archived"
                    confirm={`Delete ${project.name} for everyone, with its tasks, shoot days, crew bookings, deliverables and budget? This can't be undone. Files already in Google Drive stay there.`}
                  />
                </>
              ) : (
                <ActionButton
                  action={archiveProject.bind(null, project.id, true)}
                  label="Archive project"
                  variant="ghost"
                  confirm={`Archive ${project.name}? It leaves the project lists, dashboards and the client and crew portals. Everything on it is kept, and you can restore it from Projects → Archived.`}
                />
              ))}
          </>
        }
      >
        <Tabs base={base} active={tab} tabs={tabs} />
      </PageHeader>

      {tab === "overview" && (
        <div className="flex flex-col gap-4">
          <JourneyStrip
            steps={projectJourney({
              project,
              today: isoInDays(0),
              money: hub.isLeadership,
              leads: hub.isLeadership ? await hub.load("leads").catch(() => []) : [],
              briefs,
              estimates: hub.isLeadership ? await hub.load("estimates").catch(() => []) : [],
              tasks,
              shootDays,
              callSheets: await hub.load("callSheets").catch(() => []),
              bookings,
              deliverables,
              invoices: hub.isLeadership ? await hub.load("invoices").catch(() => []) : [],
              milestones: hub.isLeadership ? await hub.load("billingMilestones").catch(() => []) : [],
              signatures: await hub.load("signatureRequests").catch(() => []),
            } as unknown as JourneyInput)}
          />
          <Panel title="Project details" description="Click any value to change it. Changes save straight away.">
            <RecordFields
              table="projects"
              row={plain([project])[0]}
              canEdit={hub.isStaff}
              creatableTables={creatableTablesFor(hub)}
              fields={[
                f.text("name", "Name", { required: true }),
                f.ref("clientId", "Client", names.clients, undefined, { refTable: "clients", required: true }),
                f.sel("stage", "Stage", "projectStage", { required: true }),
                f.sel("health", "Health", "health"),
                f.ref("producerId", "Producer", names.people),
                f.date("startDate", "Start", { required: true }),
                f.date("endDate", "End", { required: true }),
                f.text("nextMilestone", "Next milestone"),
                f.ref("locationId", "Location", Object.fromEntries(locations.map((row) => [row.id, row.name])), undefined, { refTable: "locations" }),
                f.url("driveUrl", "Drive link", { hidden: false }),
                f.url("frameioUrl", "Frame.io link", { hidden: false }),
                f.long("summary", "Summary", { hidden: false }),
              ]}
            />
          </Panel>
          <StatRow>
            <StatTile label="Open tasks" value={openTasks.length} hint={lateTasks.length ? `${lateTasks.length} late` : "None late"} tone={lateTasks.length ? "bad" : "good"} />
            <StatTile label="Next shoot" value={nextShoot ? formatDate(nextShoot.date) : "—"} hint={nextShoot ? `${nextShoot.location}, call ${nextShoot.callTime}` : "No shoot days ahead"} />
            <StatTile label="Deliverables" value={`${delivered}/${dels.length}`} hint="approved or delivered" />
            {hub.isLeadership && fin ? (
              <StatTile
                label="Forecast vs budget"
                value={`${Math.round((fin.forecastCost.amountCents / Math.max(1, fin.budget.amountCents)) * 100)}%`}
                hint={`${formatMoneyWhole(fin.forecastCost.amountCents, fin.forecastCost.currency)} of ${formatMoneyWhole(fin.budget.amountCents, fin.budget.currency)}`}
                tone={fin.forecastCost.amountCents > fin.budget.amountCents ? "bad" : "good"}
              />
            ) : (
              <StatTile label="Review rounds" value={project.reviewRounds} hint="in the package" />
            )}
          </StatRow>
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Summary" className="lg:col-span-2">
              <p className="text-sm">{project.summary ?? "No summary yet."}</p>
              {brief && (
                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-medium text-muted-foreground">Objective</div>
                    {brief.objective}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-muted-foreground">Audience</div>
                    {brief.audience}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-muted-foreground">Key messages</div>
                    {brief.keyMessages}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-muted-foreground">Platforms</div>
                    {brief.platforms.join(", ")}
                  </div>
                </div>
              )}
            </Panel>
            <Panel title="Location" href={location ? `https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}` : undefined} hrefLabel="Directions">
              {location ? (
                <div className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">{location.name}</span>
                  <span className="text-muted-foreground">{location.address}</span>
                  <MapPreview place={location} height={180} links={false} className="mt-1" />
                  {location.parking && <span>Parking: {location.parking}</span>}
                  {location.contactName && (
                    <span>
                      Contact: {location.contactName} {location.contactPhone}
                    </span>
                  )}
                </div>
              ) : (
                <Empty>No location yet.</Empty>
              )}
            </Panel>
            <Panel title="Late and due this week" href={`${base}?tab=tasks`}>
              <List>
                {openTasks
                  .filter((row) => row.due && row.due <= isoInDays(7))
                  .slice(0, 6)
                  .map((row) => (
                    <ListRow key={row.id} title={row.title} meta={`${names.people[row.assigneeId ?? ""] ?? "Unassigned"} · due ${formatDate(row.due!)}`} aside={<StatusPill set="taskStatus" value={row.status} />} />
                  ))}
              </List>
              {openTasks.length === 0 && <Empty>All done.</Empty>}
            </Panel>
            <Panel title="Shoot days" href={`${base}?tab=shoots`}>
              <List>
                {days.map((row) => (
                  <ListRow
                    key={row.id}
                    title={<Link href={`/production/${row.id}`}>Day {row.dayNumber} · {formatDate(row.date)}</Link>}
                    meta={`${row.location} · call ${row.callTime}${row.backupDate ? ` · backup ${formatDate(row.backupDate)}` : ""}`}
                    aside={<StatusPill set="weatherRisk" value={row.weatherRisk} />}
                  />
                ))}
              </List>
              {days.length === 0 && <Empty>No shoot days yet.</Empty>}
            </Panel>
            <Panel title="Reviews" href="/reviews">
              <List>
                {reviewRounds
                  .filter((row) => row.projectId === id)
                  .slice(0, 5)
                  .map((row) => (
                    <ListRow key={row.id} title={`${names.deliverables[row.deliverableId] ?? "Cut"} · round ${row.round}`} meta={row.sentOn ? `Sent ${formatDate(row.sentOn)}` : "Not sent"} aside={<StatusPill set="reviewStatus" value={row.status} />} />
                  ))}
              </List>
            </Panel>
            {monday && (
              <Panel title="Monday.com" href={monday.item?.url ?? undefined} hrefLabel="Open in Monday" testId="project-monday">
                {monday.item ? (
                  <div className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">{monday.item.name}</span>
                    <span className="text-muted-foreground">
                      {[monday.item.group, monday.item.columns["stage"], monday.item.columns["health"]].filter(Boolean).join(" · ")}
                    </span>
                    {monday.item.columns["next milestone"] && <span>Next in Monday: {monday.item.columns["next milestone"]}</span>}
                    <span className="text-xs text-muted-foreground">
                      {projectTasks.filter((row) => row.mondayId).length} of {projectTasks.length} tasks linked{monday.item.updatedAt ? ` · updated in Monday ${formatDate(monday.item.updatedAt)}` : ""}
                      {monday.live ? "" : " · built-in board"}
                    </span>
                  </div>
                ) : (
                  <Empty>{monday.problem ?? "This project's Monday item wasn't found. It may have been deleted or moved; sync again from Settings → Integrations."}</Empty>
                )}
              </Panel>
            )}
            {hub.isLeadership && fin && (
              <Panel title="Budget" href={`${base}?tab=budget`}>
                <Meter pct={(fin.actualCost.amountCents / Math.max(1, fin.budget.amountCents)) * 100} label="Spent of budget" />
                <p className="mt-2 text-sm text-muted-foreground">
                  {formatMoneyWhole(fin.actualCost.amountCents, fin.actualCost.currency)} spent, {formatMoneyWhole(fin.forecastCost.amountCents, fin.forecastCost.currency)} forecast.
                </p>
              </Panel>
            )}
          </div>
        </div>
      )}

      {tab === "tasks" && (
        <TableBlock
          hub={hub}
          table="tasks"
          tableKey={`tasks:${id}`}
          rows={plain(projectTasks)}
          fields={taskFields(names, false)}
          titleField="title"
          views={["grid", "kanban", "gantt", "calendar", "form"]}
          defaultView="grid"
          defaultGroupBy="phase"
          kanbanField="status"
          dateField="due"
          startField="start"
          endField="due"
          canCreate
          createLabel="New task"
          createDefaults={{ projectId: id, status: "todo", priority: "normal", phase: "pre_production" }}
          ganttSubField="assigneeId"
          presets={[{ name: "By phase", config: { groupBy: "phase" } }, { name: "Timeline by phase", config: { view: "gantt", groupBy: "phase" } }]}
        />
      )}

      {tab === "deck" && <DeckTab hub={hub} projectId={id} />}

      {tab === "slides" && <DeckDecks hub={hub} projectId={id} />}

      {tab === "files" && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Briefs, references, decks and assets for this project. Attach files up to 4 MB, or paste a link to Drive, Dropbox, Frame.io or any web page.
          </p>
          <Panel
            title="Attached files"
            description={
              project.driveUrl
                ? "Briefs, references, docs and contracts. Each one is renamed with the project code and saved in its folder in the project's Drive folder too."
                : "Briefs, references, docs and contracts, renamed with the project code."
            }
            testId="attached-files"
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-start gap-2">
                {project.driveUrl && (
                  <Button asChild size="sm" variant="outline">
                    <a href={project.driveUrl} target="_blank" rel="noreferrer">
                      <FolderOpen className="size-3.5" /> Open Drive folder
                    </a>
                  </Button>
                )}
                {canMakeFolder || project.driveUrl ? (
                  <ActionButton action={createProjectDriveFolder.bind(null, project.id)} label={project.driveUrl ? "Update Drive folder" : "Make Drive folder"} />
                ) : null}
              </div>
              {!project.driveUrl && drive && driveStatusHint(drive) && <p className="text-xs text-muted-foreground">{driveStatusHint(drive)}</p>}
              {attached.length > 0 ? <FileLinks files={attached} showKind /> : <Empty>No files attached yet.</Empty>}
              <AttachFiles projectId={project.id} toDrive={Boolean(project.driveUrl) || canMakeFolder} />
            </div>
          </Panel>
          <SignaturesPanel hub={hub} project={project} />
          <Panel title="Decks" description="The pre-production and shoot day decks. Edit opens the Google Slides file; PDF and PowerPoint are exports." testId="files-decks">
            <DeckDecks hub={hub} projectId={id} compact />
          </Panel>
          {callSheetFiles.length > 0 && (
            <Panel title="Call sheets" description="PDFs the hub made from each shoot day's call sheet. They go out with the crew email or Gmail draft.">
              <FileLinks files={callSheetFiles} />
            </Panel>
          )}
          <TableBlock
            hub={hub}
            table="projectLinks"
            tableKey={`projectLinks:${id}`}
            rows={plain(links)}
            fields={inForm([f.text("label", "Name", { width: "16rem" }), f.url("url", "Link", { hidden: false }), f.sel("kind", "Type", "linkKind")], ["label", "url", "kind"], ["label", "url"])}
            titleField="label"
            views={["grid", "form"]}
            defaultView="grid"
            canCreate
            createLabel="Add a link"
            createDefaults={{ projectId: id, kind: "doc" }}
            emptyText="No links yet. Add the brief, references or the shared folder."
          />
        </div>
      )}

      {tab === "shoots" && (
        <div className="flex flex-col gap-6">
          <TableBlock
            hub={hub}
            table="shootDays"
            tableKey={`shootDays:${id}`}
            rows={plain(days)}
            fields={shootDayFields(names, false)}
            titleField="location"
            views={["grid", "calendar", "gantt", "form"]}
            dateField="date"
            href="/production/{id}"
            canCreate
            createLabel="Add shoot day"
            createDefaults={{ projectId: id, locationId: project.locationId, location: location?.name ?? "", callTime: "06:30", dayNumber: days.length + 1, outdoor: true, weatherRisk: "clear", callSheet: "not_started", status: "planned", runningOrder: [] }}
          />
          <Panel title="Release forms" description="Talent and location releases filled in with this project, client, shoot dates and location. Open a shoot day for forms dated for that day.">
            <ReleaseDownloads projectId={id} />
          </Panel>
        </div>
      )}

      {tab === "crew" && (
        <div className="flex flex-col gap-6">
          <TableBlock
            hub={hub}
            table="crewBookings"
            tableKey={`crewBookings:${id}`}
            rows={plain(projectBookings)}
            fields={bookingFields(names, false)}
            titleField="role"
            views={["grid", "kanban", "form"]}
            kanbanField="status"
            canCreate
            createLabel="Book crew"
            createDefaults={{ projectId: id, status: "pencil", backup: false }}
            presets={[{ name: "By shoot day", config: { groupBy: "shootDayId" } }]}
          />
          <CrewSearch
            projectId={id}
            defaultCentre={location ? { name: location.name, lat: location.lat, lng: location.lng } : null}
            dates={days.filter((row) => row.date >= today).map((row) => row.date)}
            searches={await loadSearches(hub, id)}
          />
        </div>
      )}

      {tab === "deliverables" && (
        <TableBlock
          hub={hub}
          table="deliverables"
          tableKey={`deliverables:${id}`}
          rows={plain(dels)}
          fields={deliverableFields(names, false)}
          titleField="title"
          views={["grid", "kanban", "gantt", "gallery", "form"]}
          kanbanField="editStage"
          dateField="due"
          ganttMilestones
          ganttSubField="platform"
          galleryFields={["platform", "aspect", "status", "due"]}
          canCreate
          createLabel="Add deliverable"
          createDefaults={{ projectId: id, status: "in_edit", editStage: "ingest", version: 0, captions: true, qcPassed: false, aiAssisted: false }}
        />
      )}

      {tab === "budget" && hub.isLeadership && (
        <BudgetTab
          hub={hub}
          projectId={id}
          projectName={project.name}
          lines={budgetLines.filter((row) => row.projectId === id)}
          fin={fin}
          currency={fin?.budget.currency ?? clientCurrency}
        />
      )}

      {tab === "wrap" && <WrapReport hub={hub} project={project} clientName={names.clients[project.clientId] ?? ""} />}

      {tab === "activity" && (
        <Panel title="Activity" description="Every change to this project, by people and agents.">
          <List>
            {activity
              .filter((row) => row.projectId === id || (row.recordTable === "projects" && row.recordId === id))
              .slice(0, 80)
              .map((row) => (
                <ListRow key={row.id} title={readableSummary(row.summary, row.field)} meta={`${row.actorName} · ${formatDateTime(row.createdAt)}`} />
              ))}
          </List>
        </Panel>
      )}
    </PageBody>
  );
}

async function BudgetTab({
  hub,
  projectId,
  projectName,
  lines,
  fin,
  currency,
}: {
  hub: Awaited<ReturnType<typeof staffHub>>;
  projectId: string;
  projectName: string;
  lines: BudgetLine[];
  fin: ProjectFinancials | undefined;
  currency: Currency;
}) {
  if (!(await budgetSheetReady())) {
    // The database hasn't had the budget sheet patch yet: keep the simple list working.
    return (
      <div className="flex flex-col gap-4">
        <Panel title="One-off database update needed" description="The line-by-line budget sheet needs two small changes to the database before it can save.">
          <p className="text-sm">
            In Supabase, open SQL Editor → New query, paste the file <strong>supabase-patch-budget-sheet.sql</strong> from the project files and press Run. Then reload this page.
          </p>
        </Panel>
        <TableBlock
          hub={hub}
          table="budgetLines"
          tableKey={`budgetLines:${projectId}`}
          rows={plain(lines)}
          fields={inForm(
            [f.text("description", "Line", { width: "18rem" }), f.sel("category", "Section", "budgetSection"), f.money("estimate", "Estimate"), f.money("actual", "Actual")],
            ["description", "category", "estimate", "actual"],
            ["description"],
          )}
          titleField="description"
          views={["grid", "form"]}
          canCreate
          createLabel="Add line"
          createDefaults={{ projectId, category: "production" }}
          presets={[{ name: "By section", config: { groupBy: "category" } }]}
        />
      </div>
    );
  }
  return (
    <BudgetSheet
      projectId={projectId}
      projectName={projectName}
      lines={lines.map((row) => ({
        id: row.id,
        category: row.category,
        description: row.description,
        estimate: row.estimate,
        actual: row.actual,
        sortOrder: row.sortOrder ?? null,
        units: row.units ?? null,
        unitLabel: row.unitLabel ?? null,
        time: row.time ?? null,
        timeLabel: row.timeLabel ?? null,
        rate: row.rate ?? null,
        notes: row.notes ?? null,
        final: row.final ?? null,
        createdAt: row.createdAt,
      }))}
      feePct={fin?.feePct ?? null}
      insurancePct={fin?.insurancePct ?? null}
      currency={currency}
      agreed={fin && fin.budget.amountCents > 0 ? fin.budget.amountCents : null}
    />
  );
}

async function DeckTab({ hub, projectId }: { hub: Awaited<ReturnType<typeof staffHub>>; projectId: string }) {
  const deck = await loadDeck(hub, projectId);
  return (
    <div className="flex flex-col gap-8">
      <DeckDecks hub={hub} projectId={projectId} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">What goes into the decks</h2>
            {deck.deckId && (
              <div className="flex items-center gap-2 text-sm">
                Status <StatusPill set="deckStatus" value={deck.status} />
                <span className="text-muted-foreground">Edit a section here and the decks pick it up. Live sections update from the project; AI drafts stay labelled until edited.</span>
              </div>
            )}
          </div>
          {deck.deckId && <ActionButton action={draftDeck.bind(null, projectId)} label="Redraft AI sections" ai />}
        </div>
        {deck.deckId ? <DeckView sections={deck.sections} projectId={projectId} mode="staff" /> : <Empty>This project has no deck sections yet.</Empty>}
      </div>
    </div>
  );
}

/** The project's Monday item, read live. A Monday outage never breaks the page. */
async function mondayItem(mondayId: string): Promise<{ item: MondayItem | null; live: boolean; problem: string | null }> {
  const adapter = getMondayAdapter();
  try {
    const [item] = await adapter.itemsById([mondayId]);
    return { item: item ?? null, live: adapter.live, problem: null };
  } catch (error) {
    return { item: null, live: adapter.live, problem: error instanceof Error ? error.message : "Couldn't reach Monday.com." };
  }
}
