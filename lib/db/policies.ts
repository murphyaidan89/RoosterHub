import type { Role } from "@/lib/auth/roles";
import type { Row, TableName } from "./registry";

/**
 * Who can read and change which rows: the TypeScript twin of the row-level
 * security policies in db/supabase/migrations (CLAUDE.md rule 1). The
 * in-memory store runs every read and write through these; with Supabase
 * configured Postgres enforces the SQL versions and these still run as a
 * second check. db/tests and lib/__tests__/policies.test.ts keep them honest.
 *
 * Rules in one breath (docs/roles-permissions.md):
 * - Leadership & Ops: everything.
 * - Employee: the production side. No rates, costs, budgets, margins,
 *   estimates or the Business group (sales, finance, reports, people).
 * - Freelance: their own crew record, bookings, availability and invoices,
 *   plus what the call sheet and shoot-day deck need for shoots they're on.
 * - Client: their own company's projects, the client view of decks, reviews,
 *   deliverables and invoices. Never costs or internal notes.
 */

export type Viewer = { id: string; role: Role };

export type Op = "insert" | "update" | "delete";

/** Everything a policy may look up. Built once per request in the store. */
export type PolicyContext = {
  viewer: Viewer;
  /** Client company of a client login. */
  clientId: string | null;
  /** Crew record of a freelancer login. */
  crewId: string | null;
  /** Projects the viewer can see. Staff: all. */
  projectIds: Set<string>;
  /** Shoot days a freelancer is booked on (not released or declined). */
  shootDayIds: Set<string>;
  /** Crew booked alongside the freelancer, for the call sheet. */
  coCrewIds: Set<string>;
  /** Locations of visible shoot days and projects. */
  locationIds: Set<string>;
  /** Deliverable ids on visible projects, for portal reads. */
  deliverableIds: Set<string>;
  /** Roles of profiles, for "staff can see staff". */
  profileRoles: Map<string, Role>;
};

/** Tables only Leadership & Ops can read or change. */
export const LEADERSHIP_TABLES = new Set<TableName>([
  "staffRates",
  "leads",
  "estimateLines",
  "rateCard",
  "packagePrices",
  "caseStudies",
  "pitches",
  "projectFinancials",
  "budgetLines",
  "crewRates",
  "billingMilestones",
  "purchaseOrders",
  "usageBuyouts",
  "contracts",
  "clientFeedback",
  "agentRuns",
  "agentSettings",
  "customAgents",
  "backups",
  "integrations",
  "restoreTests",
]);

/** Tables every staff member can read and edit, and nobody else can see. */
export const STAFF_TABLES = new Set<TableName>([
  "contacts",
  "packages",
  "tasks",
  "weatherChecks",
  "equipment",
  "crewSearches",
  "crewSearchResults",
  "suppliers",
  "footageClips",
  "licences",
  "assignments",
  "projectLinks",
  "projectFiles",
  "callSheetTemplates",
  "signatureRequests",
]);

/** Tables written only by the system (the store itself), never directly. */
export const SYSTEM_TABLES = new Set<TableName>(["activityLog"]);

const isLeadership = (ctx: PolicyContext) => ctx.viewer.role === "leadership";
const isStaff = (ctx: PolicyContext) => ctx.viewer.role === "leadership" || ctx.viewer.role === "employee";
const isClient = (ctx: PolicyContext) => ctx.viewer.role === "client";
const isFreelance = (ctx: PolicyContext) => ctx.viewer.role === "freelance";
const mine = (ctx: PolicyContext, userId: string | null | undefined) => Boolean(userId) && userId === ctx.viewer.id;

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRow = Record<string, any>;
type Rule = (row: AnyRow, ctx: PolicyContext) => boolean;

const projectReadable: Rule = (row, ctx) => ctx.projectIds.has(row.projectId);

const READ: Partial<Record<TableName, Rule>> = {
  profiles: (row, ctx) =>
    mine(ctx, row.id) ||
    isLeadership(ctx) ||
    // Staff names, titles and work contact details are visible to everyone signed in
    // (producer on a call sheet, account lead in the portal). Portal users never see each other.
    row.role === "leadership" ||
    row.role === "employee",

  clients: (row, ctx) =>
    isStaff(ctx) || (isClient(ctx) && row.id === ctx.clientId) || (isFreelance(ctx) && clientOfVisibleProject(row.id, ctx)),

  estimates: (row, ctx) =>
    isLeadership(ctx) || (isClient(ctx) && row.clientId === ctx.clientId && row.status !== "draft"),

  projects: (row, ctx) => isStaff(ctx) || ctx.projectIds.has(row.id),

  checkIns: (row, ctx) => isLeadership(ctx) || mine(ctx, row.userId),

  briefs: (row, ctx) =>
    isStaff(ctx) ||
    (isClient(ctx) && (row.clientId === ctx.clientId || (row.projectId && ctx.projectIds.has(row.projectId)))),

  decks: (row, ctx) =>
    isStaff(ctx) ||
    (isClient(ctx) && ctx.projectIds.has(row.projectId) && row.status !== "ai_draft") ||
    (isFreelance(ctx) && ctx.projectIds.has(row.projectId)),

  deckSections: (row, ctx) => {
    if (row.internalOnly) return isLeadership(ctx);
    if (isStaff(ctx)) return true;
    if (!ctx.projectIds.has(row.projectId)) return false;
    if (isClient(ctx)) return row.clientVisible && row.status !== "ai_draft";
    return row.crewVisible;
  },

  shots: projectReadable,

  locations: (row, ctx) => isStaff(ctx) || ctx.locationIds.has(row.id),

  shootDays: (row, ctx) =>
    isStaff(ctx) ||
    (isClient(ctx) && ctx.projectIds.has(row.projectId)) ||
    (isFreelance(ctx) && ctx.shootDayIds.has(row.id)),

  callSheets: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && ctx.shootDayIds.has(row.shootDayId) && row.status === "sent"),

  callSheetConfirmations: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && row.crewId === ctx.crewId),

  offloadLogs: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && ctx.shootDayIds.has(row.shootDayId)),
  incidents: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && ctx.shootDayIds.has(row.shootDayId)),
  kitBookings: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && ctx.shootDayIds.has(row.shootDayId)),

  crew: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && (row.id === ctx.crewId || ctx.coCrewIds.has(row.id))),

  crewAvailability: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && row.crewId === ctx.crewId),

  crewBookings: (row, ctx) =>
    isStaff(ctx) ||
    (isFreelance(ctx) &&
      (row.crewId === ctx.crewId
        ? row.status !== "released"
        : ctx.shootDayIds.has(row.shootDayId) && row.status === "confirmed")),

  deliverables: (row, ctx) => isStaff(ctx) || (isClient(ctx) && ctx.projectIds.has(row.projectId)),

  reviewRounds: (row, ctx) =>
    isStaff(ctx) || (isClient(ctx) && ctx.projectIds.has(row.projectId) && row.status !== "internal_review"),

  reviewComments: (row, ctx) => isStaff(ctx) || (isClient(ctx) && ctx.projectIds.has(row.projectId)),

  invoices: (row, ctx) =>
    isLeadership(ctx) || (isClient(ctx) && row.clientId === ctx.clientId && row.status !== "draft"),

  freelancerInvoices: (row, ctx) => isLeadership(ctx) || (isFreelance(ctx) && row.crewId === ctx.crewId),

  expenses: (row, ctx) => isLeadership(ctx) || mine(ctx, row.userId),
  timeEntries: (row, ctx) => isLeadership(ctx) || mine(ctx, row.userId),
  leave: (row, ctx) => isLeadership(ctx) || mine(ctx, row.userId),

  knowledgeDocs: (row, ctx) => isStaff(ctx) || (isFreelance(ctx) && row.crewVisible),

  emailThreads: (row, ctx) => isStaff(ctx) && (row.mailbox !== "personal" || mine(ctx, row.ownerId)),

  approvals: (row, ctx) => isLeadership(ctx) || (isStaff(ctx) && row.audience === "staff"),

  notifications: (row, ctx) => mine(ctx, row.userId),

  activityLog: (row, ctx) => isLeadership(ctx) || (isStaff(ctx) && !LEADERSHIP_TABLES.has(row.recordTable)),

  comments: (row, ctx) =>
    (isLeadership(ctx) ||
      (isStaff(ctx) && !LEADERSHIP_TABLES.has(row.recordTable as TableName) && row.recordTable !== "invoices")) ||
    (isClient(ctx) && row.audience === "client" && Boolean(row.projectId) && ctx.projectIds.has(row.projectId)),

  savedViews: (row, ctx) => mine(ctx, row.userId) || (isStaff(ctx) && row.shared),
  // Dropdown labels only: everyone signed in needs them to show a status.
  customOptions: () => true,
  // Settings such as the Drive folder template: the team uses them, Leadership changes them.
  workspaceSettings: (_row, ctx) => isStaff(ctx),
};

function clientOfVisibleProject(clientId: string, ctx: PolicyContext & { projectClients?: Set<string> }) {
  return ctx.projectClients?.has(clientId) ?? false;
}

export function canRead<N extends TableName>(table: N, row: Row<N>, ctx: PolicyContext): boolean {
  if (LEADERSHIP_TABLES.has(table)) return isLeadership(ctx);
  if (STAFF_TABLES.has(table)) return isStaff(ctx);
  const rule = READ[table];
  if (!rule) return isLeadership(ctx);
  return rule(row as AnyRow, ctx);
}

/* ------------------------------------------------------------------ */
/* Writes                                                              */
/* ------------------------------------------------------------------ */

const WRITE: Partial<Record<TableName, (op: Op, row: AnyRow, ctx: PolicyContext) => boolean>> = {
  profiles: (op, row, ctx) => isLeadership(ctx) || (op === "update" && mine(ctx, row.id)),
  clients: (_op, _row, ctx) => isLeadership(ctx),
  estimates: (op, row, ctx) =>
    isLeadership(ctx) || (isClient(ctx) && op === "update" && row.clientId === ctx.clientId && row.status !== "draft"),
  projects: (op, _row, ctx) => isLeadership(ctx) || (isStaff(ctx) && op !== "delete"),
  checkIns: (_op, row, ctx) => isLeadership(ctx) || mine(ctx, row.userId),
  briefs: (op, row, ctx) => isStaff(ctx) || (isClient(ctx) && op === "insert" && row.clientId === ctx.clientId),
  decks: (_op, _row, ctx) => isStaff(ctx),
  deckSections: (op, row, ctx) =>
    (isStaff(ctx) && (!row.internalOnly || isLeadership(ctx))) ||
    (isClient(ctx) && op === "update" && ctx.projectIds.has(row.projectId) && row.clientVisible),
  shots: (op, row, ctx) => isStaff(ctx) || (isFreelance(ctx) && op === "update" && ctx.projectIds.has(row.projectId)),
  locations: (_op, _row, ctx) => isStaff(ctx),
  shootDays: (_op, _row, ctx) => isStaff(ctx),
  callSheets: (_op, _row, ctx) => isStaff(ctx),
  callSheetConfirmations: (op, row, ctx) =>
    isStaff(ctx) || (isFreelance(ctx) && op === "update" && row.crewId === ctx.crewId),
  offloadLogs: (op, row, ctx) =>
    isStaff(ctx) || (isFreelance(ctx) && op !== "delete" && ctx.shootDayIds.has(row.shootDayId)),
  incidents: (op, row, ctx) =>
    isStaff(ctx) || (isFreelance(ctx) && op !== "delete" && ctx.shootDayIds.has(row.shootDayId)),
  kitBookings: (_op, _row, ctx) => isStaff(ctx),
  crew: (op, row, ctx) => isStaff(ctx) || (isFreelance(ctx) && op === "update" && row.id === ctx.crewId),
  crewAvailability: (_op, row, ctx) => isStaff(ctx) || (isFreelance(ctx) && row.crewId === ctx.crewId),
  crewBookings: (op, row, ctx) =>
    isStaff(ctx) || (isFreelance(ctx) && op === "update" && row.crewId === ctx.crewId),
  deliverables: (_op, _row, ctx) => isStaff(ctx),
  reviewRounds: (op, row, ctx) =>
    isStaff(ctx) ||
    (isClient(ctx) && op === "update" && ctx.projectIds.has(row.projectId) && row.status !== "internal_review"),
  reviewComments: (op, row, ctx) =>
    isStaff(ctx) || (isClient(ctx) && op === "insert" && ctx.projectIds.has(row.projectId)),
  invoices: (_op, _row, ctx) => isLeadership(ctx),
  freelancerInvoices: (op, row, ctx) =>
    isLeadership(ctx) ||
    (isFreelance(ctx) && op === "insert" && row.crewId === ctx.crewId && row.status === "submitted"),
  expenses: (op, row, ctx) => isLeadership(ctx) || (mine(ctx, row.userId) && op === "insert" && row.status === "submitted"),
  timeEntries: (op, row, ctx) => isLeadership(ctx) || (mine(ctx, row.userId) && isStaff(ctx)),
  leave: (op, row, ctx) => isLeadership(ctx) || (mine(ctx, row.userId) && op === "insert" && row.status === "requested"),
  knowledgeDocs: (_op, _row, ctx) => isStaff(ctx),
  emailThreads: (_op, row, ctx) => isStaff(ctx) && (row.mailbox !== "personal" || mine(ctx, row.ownerId)),
  approvals: (_op, row, ctx) => isLeadership(ctx) || (isStaff(ctx) && row.audience === "staff"),
  notifications: (op, row, ctx) => mine(ctx, row.userId) && op !== "insert",
  comments: (op, row, ctx) =>
    (isStaff(ctx) && (op === "insert" || mine(ctx, row.authorId) || isLeadership(ctx))) ||
    (isClient(ctx) && op === "insert" && row.audience === "client" && ctx.projectIds.has(row.projectId)),
  savedViews: (_op, row, ctx) => mine(ctx, row.userId),
  customOptions: (_op, _row, ctx) => isStaff(ctx),
  workspaceSettings: (_op, _row, ctx) => isLeadership(ctx),
};

export function canWrite<N extends TableName>(table: N, op: Op, row: Row<N>, ctx: PolicyContext): boolean {
  if (SYSTEM_TABLES.has(table)) return false;
  if (LEADERSHIP_TABLES.has(table)) return isLeadership(ctx);
  if (STAFF_TABLES.has(table)) return isStaff(ctx);
  const rule = WRITE[table];
  if (!rule) return isLeadership(ctx);
  return rule(op, row as AnyRow, ctx);
}

/**
 * Fields a role may change on a row it can update, where narrower than "any".
 * Portal users get a short allowlist; nobody but Leadership changes roles.
 * Mirrored in SQL by column-level UPDATE grants and trigger checks.
 */
export const PORTAL_UPDATABLE: Partial<Record<TableName, string[]>> = {
  crewBookings: ["status"],
  crewAvailability: ["status", "note", "date"],
  callSheetConfirmations: ["openedAt", "confirmedAt"],
  shots: ["done"],
  offloadLogs: ["drives", "verifiedCopies", "checksumVerified", "cleared"],
  incidents: ["followUp", "description"],
  crew: ["phone", "email", "kit", "showreelUrl", "baseTown", "travelRadiusMiles", "roles"],
  reviewRounds: ["status", "decidedBy", "decidedOn"],
  deckSections: ["status"],
  estimates: ["status", "approvedOn"],
  notifications: ["readAt"],
  profiles: ["phone", "title", "lastSignIn"],
};
export const LEADERSHIP_ONLY_FIELDS: Partial<Record<TableName, string[]>> = {
  profiles: ["role", "active", "accessExpiresAt", "clientId", "email", "twoFactor"],
  // The project code goes on invoices, folders and files, so only Leadership can correct it.
  projects: ["code"],
};

export function canChangeFields(table: TableName, fields: string[], ctx: PolicyContext): boolean {
  const meaningful = fields.filter((field) => !["updatedAt", "updatedBy", "actorType"].includes(field));
  if (isLeadership(ctx)) return true;
  const leadershipOnly = LEADERSHIP_ONLY_FIELDS[table] ?? [];
  if (meaningful.some((field) => leadershipOnly.includes(field))) return false;
  if (isStaff(ctx)) return true;
  const allowed = PORTAL_UPDATABLE[table];
  return Boolean(allowed) && meaningful.every((field) => allowed!.includes(field));
}

/**
 * Fields portal users never receive even on rows they can read. Health and
 * producer are internal judgements; the call-sheet progress is internal.
 */
export function redact<N extends TableName>(table: N, row: Row<N>, ctx: PolicyContext): Row<N> {
  if (isStaff(ctx)) return row;
  if (table === "projects") return { ...row, health: null, producerId: null } as Row<N>;
  if (table === "shootDays" && isClient(ctx)) return { ...row, callSheet: "not_started", notes: null } as Row<N>;
  if (table === "shootDays") return { ...row, notes: null } as Row<N>;
  if (table === "crew") {
    const crew = row as Row<"crew">;
    if (crew.id === ctx.crewId) return row;
    // Co-crew on a call sheet: name, role and phone only.
    return {
      ...crew,
      email: null,
      kit: [],
      rating: null,
      docsStatus: "complete",
      source: "",
      experience: [],
      showreelUrl: null,
      accessExpires: null,
    } as unknown as Row<N>;
  }
  return row;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
