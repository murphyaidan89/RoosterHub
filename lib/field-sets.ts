import type { FieldDef } from "@/components/data/types";
import { f, inForm } from "@/lib/fields";

/**
 * The field lists for tables shown in more than one place, so a project tab
 * and its module page always show the same columns.
 */
export type Names = {
  projects: Record<string, string>;
  clients: Record<string, string>;
  people: Record<string, string>;
  allPeople: Record<string, string>;
  crew: Record<string, string>;
  shootDays: Record<string, string>;
  deliverables: Record<string, string>;
};

export const taskFields = (n: Names, withProject = true): FieldDef[] =>
  inForm(
    [
      f.text("title", "Task", { width: "20rem" }),
      ...(withProject ? [f.ref("projectId", "Project", n.projects, "/projects/{id}")] : []),
      f.sel("status", "Status", "taskStatus"),
      f.sel("phase", "Phase", "phase"),
      f.ref("assigneeId", "Owner", n.people),
      f.date("start", "Start", { hidden: true }),
      f.date("due", "Due"),
      f.sel("priority", "Priority", "priority"),
      f.long("notes", "Notes"),
    ],
    ["title", "projectId", "phase", "assigneeId", "due", "priority", "status"],
    ["title", "projectId"],
  );

export const shootDayFields = (n: Names, withProject = true): FieldDef[] =>
  inForm(
    [
      f.text("location", "Location", { width: "14rem" }),
      ...(withProject ? [f.ref("projectId", "Project", n.projects, "/projects/{id}")] : []),
      f.date("date", "Date"),
      f.num("dayNumber", "Day"),
      f.text("callTime", "Call"),
      f.date("backupDate", "Backup date"),
      f.sel("weatherRisk", "Weather", "weatherRisk"),
      f.sel("callSheet", "Call sheet", "callSheet"),
      f.sel("status", "Status", "shootStatus"),
      f.bool("outdoor", "Outdoor", { hidden: true }),
      f.text("wrapTime", "Wrap", { hidden: true }),
      f.long("notes", "Notes"),
    ],
    ["projectId", "location", "date", "dayNumber", "callTime", "backupDate", "outdoor"],
    ["projectId", "location", "date"],
  );

export const deliverableFields = (n: Names, withProject = true): FieldDef[] =>
  inForm(
    [
      f.text("title", "Deliverable", { width: "16rem" }),
      ...(withProject ? [f.ref("projectId", "Project", n.projects, "/projects/{id}")] : []),
      f.text("platform", "Platform"),
      f.text("aspect", "Aspect"),
      f.num("durationSec", "Seconds"),
      f.sel("status", "Status", "deliverableStatus"),
      f.sel("editStage", "Edit stage", "editStage"),
      f.ref("editorId", "Editor", n.people),
      f.date("due", "Due"),
      f.num("version", "Version", { hidden: true }),
      f.bool("captions", "Captions", { hidden: true }),
      f.bool("qcPassed", "QC passed", { hidden: true }),
      f.bool("aiAssisted", "AI-assisted", { hidden: true }),
      f.ref("internalApprovedBy", "Signed off by", n.people, undefined, { hidden: true }),
      f.url("fileUrl", "Final file link"),
    ],
    ["title", "projectId", "platform", "aspect", "durationSec", "due", "editorId"],
    ["title", "projectId", "due"],
  );

export const bookingFields = (n: Names, withProject = true): FieldDef[] =>
  inForm(
    [
      f.ref("crewId", "Crew", n.crew, "/crew/{id}", { width: "12rem" }),
      f.text("role", "Role"),
      ...(withProject ? [f.ref("projectId", "Project", n.projects, "/projects/{id}")] : []),
      f.ref("shootDayId", "Shoot day", n.shootDays, "/production/{id}"),
      f.sel("status", "Status", "bookingStatus"),
      f.bool("backup", "Backup hold"),
      f.date("holdExpires", "Hold until"),
    ],
    ["crewId", "role", "projectId", "shootDayId", "status", "holdExpires"],
    ["crewId", "role", "shootDayId"],
  );

export const reviewRoundFields = (n: Names): FieldDef[] => [
  f.ref("deliverableId", "Deliverable", n.deliverables, undefined, { width: "14rem", editable: false }),
  f.ref("projectId", "Project", n.projects, "/projects/{id}", { editable: false }),
  f.num("round", "Round"),
  f.sel("status", "Status", "reviewStatus"),
  f.date("sentOn", "Sent"),
  f.ref("internalSignedOffBy", "Signed off by", n.people),
  f.text("decidedBy", "Decided by", { hidden: true }),
  f.date("decidedOn", "Decided", { hidden: true }),
  f.bool("tasksCreated", "Tasks created"),
  f.url("frameioUrl", "Frame.io link"),
];

export const invoiceFields = (n: Names): FieldDef[] =>
  inForm(
    [
      f.text("number", "Invoice", { width: "8rem" }),
      f.ref("clientId", "Client", n.clients),
      f.ref("projectId", "Project", n.projects, "/projects/{id}"),
      f.sel("kind", "Kind", "invoiceKind"),
      f.money("amount", "Amount (ex VAT)"),
      f.num("vatRatePct", "VAT %", { hidden: true }),
      f.date("issued", "Issued"),
      f.date("due", "Due"),
      f.sel("status", "Status", "invoiceStatus"),
      f.date("paidOn", "Paid on"),
      f.date("lastReminderOn", "Last reminder", { hidden: true }),
      f.text("accountingId", "Xero ID", { hidden: true }),
    ],
    ["number", "clientId", "projectId", "kind", "amount", "issued", "due"],
    ["number", "clientId", "projectId", "amount", "due"],
  );
