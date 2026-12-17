import type { ProjectTemplate, Tier } from "@/lib/db/types";

/**
 * Display labels and status tones for every enum in the hub, in one place so
 * every page says the same thing the same way (Irish/UK English).
 */
export type Tone = "neutral" | "good" | "warn" | "bad" | "muted" | "info" | "accent";
export type Option = { value: string; label: string; tone?: Tone };

const opts = (pairs: [string, string, Tone?][]): Option[] => pairs.map(([value, label, tone]) => ({ value, label, tone }));

export const OPTIONS = {
  projectStage: opts([
    ["lead", "Lead", "muted"],
    ["estimate_sent", "Estimate sent", "info"],
    ["pre_production", "Pre-production", "accent"],
    ["shoot_week", "Shoot week", "warn"],
    ["post", "Post", "info"],
    ["delivered", "Delivered", "good"],
    ["wrapped", "Wrapped", "muted"],
  ]),
  health: opts([
    ["on_track", "On track", "good"],
    ["at_risk", "At risk", "warn"],
    ["off_track", "Off track", "bad"],
  ]),
  template: opts([
    ["golf", "Golf course"],
    ["sports_event", "Sports event"],
    ["hospitality", "Hospitality"],
    ["other", "Other"],
  ]),
  tier: opts([
    ["birdie", "Birdie"],
    ["eagle", "Eagle"],
    ["albatross", "Albatross"],
  ]),
  phase: opts([
    ["pre_production", "Pre-production", "accent"],
    ["production", "Production", "warn"],
    ["post", "Post", "info"],
    ["delivery", "Delivery & wrap", "good"],
  ]),
  // Monday.com's default status and priority labels, so the team sees the same
  // words in both tools (Aidan, 10/12/2026). Stored values are unchanged.
  taskStatus: opts([
    ["todo", "Not started", "muted"],
    ["in_progress", "Working on it", "warn"],
    ["blocked", "Stuck", "bad"],
    ["done", "Done", "good"],
  ]),
  priority: opts([
    ["low", "Low", "info"],
    ["normal", "Medium", "accent"],
    ["high", "High", "bad"],
  ]),
  leadStage: opts([
    ["new", "New", "muted"],
    ["qualified", "Qualified", "neutral"],
    ["brief_received", "Brief received", "accent"],
    ["estimate_sent", "Estimate sent", "info"],
    ["negotiating", "Negotiating", "warn"],
    ["won", "Won", "good"],
    ["lost", "Lost", "bad"],
  ]),
  estimateStatus: opts([
    ["draft", "Draft", "muted"],
    ["sent", "Sent", "info"],
    ["approved", "Approved", "good"],
    ["rejected", "Rejected", "bad"],
  ]),
  rateCategory: opts([
    ["crew", "Crew"],
    ["kit", "Kit"],
    ["post", "Post"],
    ["licence", "Licence"],
    ["travel", "Travel"],
  ]),
  budgetSection: opts([
    ["pre_production", "Pre-production"],
    ["production", "Production crew"],
    ["talent", "Talent & locations"],
    ["equipment", "Equipment"],
    ["post", "Post production"],
    ["travel", "Travel & expenses"],
    ["licence", "Music & licences"],
    ["other", "Other"],
  ]),
  weatherRisk: opts([
    ["clear", "Fair", "good"],
    ["watch", "Keep an eye", "warn"],
    ["poor", "Poor", "bad"],
  ]),
  callSheet: opts([
    ["not_started", "Not started", "muted"],
    ["draft", "Draft", "warn"],
    ["sent", "Sent", "good"],
  ]),
  shootStatus: opts([
    ["planned", "Planned", "muted"],
    ["confirmed", "Confirmed", "good"],
    ["moved", "Moved", "warn"],
    ["wrapped", "Wrapped", "neutral"],
  ]),
  bookingStatus: opts([
    ["pencil", "Pencilled", "warn"],
    ["confirmed", "Confirmed", "good"],
    ["released", "Released", "muted"],
    ["declined", "Declined", "bad"],
  ]),
  deliverableStatus: opts([
    ["in_edit", "In edit", "info"],
    ["internal_review", "Internal review", "accent"],
    ["client_review", "With client", "warn"],
    ["changes", "Changes", "bad"],
    ["approved", "Approved", "good"],
    ["delivered", "Delivered", "good"],
  ]),
  editStage: opts([
    ["ingest", "Ingest", "muted"],
    ["assembly", "Assembly", "neutral"],
    ["rough_cut", "Rough cut", "info"],
    ["fine_cut", "Fine cut", "accent"],
    ["grade_sound", "Grade & sound", "warn"],
    ["final", "Final", "good"],
    ["delivered", "Delivered", "good"],
  ]),
  reviewStatus: opts([
    ["internal_review", "Internal review", "accent"],
    ["awaiting_client", "Awaiting client", "warn"],
    ["changes_requested", "Changes requested", "bad"],
    ["approved", "Approved", "good"],
  ]),
  invoiceStatus: opts([
    ["draft", "Draft", "muted"],
    ["issued", "Issued", "info"],
    ["paid", "Paid", "good"],
  ]),
  invoiceKind: opts([
    ["deposit", "Deposit"],
    ["milestone", "Milestone"],
    ["final", "Final"],
  ]),
  freelancerInvoiceStatus: opts([
    ["submitted", "Submitted", "info"],
    ["approved", "Approved", "accent"],
    ["paid", "Paid", "good"],
    ["queried", "Queried", "warn"],
  ]),
  poStatus: opts([
    ["draft", "Draft", "muted"],
    ["approved", "Approved", "info"],
    ["invoiced", "Invoiced", "accent"],
    ["paid", "Paid", "good"],
  ]),
  expenseStatus: opts([
    ["submitted", "Submitted", "info"],
    ["approved", "Approved", "accent"],
    ["rejected", "Rejected", "bad"],
    ["paid", "Paid", "good"],
  ]),
  leaveStatus: opts([
    ["requested", "Requested", "warn"],
    ["approved", "Approved", "good"],
    ["declined", "Declined", "bad"],
  ]),
  leaveKind: opts([
    ["annual", "Annual leave"],
    ["sick", "Sick leave"],
    ["training", "Training"],
    ["other", "Other"],
  ]),
  approvalStatus: opts([
    ["pending", "Waiting", "warn"],
    ["approved", "Approved", "good"],
    ["rejected", "Rejected", "bad"],
  ]),
  deckSectionStatus: opts([
    ["ai_draft", "AI draft", "accent"],
    ["in_progress", "In progress", "info"],
    ["client_approved", "Client approved", "good"],
    ["locked", "Locked", "neutral"],
  ]),
  deckStatus: opts([
    ["ai_draft", "AI draft", "accent"],
    ["in_progress", "In progress", "info"],
    ["shared", "Shared with client", "warn"],
    ["client_approved", "Client approved", "good"],
    ["locked", "Locked", "neutral"],
  ]),
  role: opts([
    ["leadership", "Leadership & Ops", "accent"],
    ["employee", "Employee", "info"],
    ["freelance", "Freelance", "warn"],
    ["client", "Client", "neutral"],
  ]),
  clientKind: opts([
    ["golf", "Golf"],
    ["hospitality", "Hospitality"],
    ["sports", "Sports"],
  ]),
  linkKind: opts([
    ["doc", "Doc", "info"],
    ["reference", "Reference", "accent"],
    ["deck", "Deck", "warn"],
    ["asset", "Asset", "good"],
    ["folder", "Folder", "neutral"],
    ["other", "Other", "neutral"],
  ]),
  locationKind: opts([
    ["golf_club", "Golf club"],
    ["hotel", "Hotel"],
    ["venue", "Venue"],
    ["outdoor", "Outdoor"],
    ["studio", "Studio"],
  ]),
  pitchKind: opts([
    ["credentials", "Credentials"],
    ["tender", "Tender"],
  ]),
  assignmentKind: opts([
    ["staff", "Staff"],
    ["crew", "Freelancer"],
    ["kit", "Kit"],
  ]),
  contactKind: opts([
    ["client", "Client"],
    ["venue", "Venue"],
    ["supplier", "Supplier"],
    ["agency", "Agency"],
  ]),
  docsStatus: opts([
    ["complete", "Complete", "good"],
    ["missing", "Missing", "bad"],
    ["expiring", "Expiring", "warn"],
  ]),
  availability: opts([
    ["free", "Free", "good"],
    ["pencilled", "Pencilled", "warn"],
    ["booked", "Booked", "bad"],
    ["unknown", "Unknown", "muted"],
  ]),
  crewAvailability: opts([
    ["available", "Available", "good"],
    ["unavailable", "Unavailable", "bad"],
  ]),
  clipOwner: opts([
    ["rooster", "We own it", "good"],
    ["shared", "Shared", "info"],
    ["client", "Client owns", "warn"],
  ]),
  caseStudyStatus: opts([
    ["draft", "Draft", "muted"],
    ["with_client", "With client", "warn"],
    ["approved", "Approved", "info"],
    ["published", "Published", "good"],
  ]),
  equipmentStatus: opts([
    ["available", "Available", "good"],
    ["booked", "Booked", "warn"],
    ["maintenance", "Maintenance", "bad"],
  ]),
  equipmentCategory: opts([
    ["camera", "Camera"],
    ["lens", "Lens"],
    ["drone", "Drone"],
    ["sound", "Sound"],
    ["grip", "Grip"],
    ["lighting", "Lighting"],
  ]),
  incidentKind: opts([
    ["accident", "Accident", "bad"],
    ["near_miss", "Near miss", "warn"],
    ["damage", "Damage", "warn"],
    ["other", "Other", "neutral"],
  ]),
  briefStatus: opts([
    ["new", "New", "warn"],
    ["in_review", "In review", "info"],
    ["converted", "Converted", "good"],
  ]),
  supplierKind: opts([
    ["rental", "Rental house"],
    ["studio", "Studio"],
    ["catering", "Catering"],
    ["transport", "Transport"],
    ["other", "Other"],
  ]),
  knowledgeKind: opts([
    ["sop", "SOP"],
    ["template", "Template"],
    ["retro", "Retro"],
    ["brief", "Brief"],
    ["spec", "Spec"],
    ["trend", "Trend"],
  ]),
  buyoutStatus: opts([
    ["active", "Active", "good"],
    ["expiring", "Expiring", "warn"],
    ["expired", "Expired", "bad"],
    ["renewed", "Renewed", "info"],
  ]),
  contractKind: opts([
    ["msa", "Master agreement"],
    ["sow", "Statement of work"],
    ["freelancer", "Freelancer contract"],
    ["nda", "NDA"],
  ]),
  pitchStatus: opts([
    ["drafting", "Drafting", "info"],
    ["submitted", "Submitted", "warn"],
    ["won", "Won", "good"],
    ["lost", "Lost", "bad"],
  ]),
  billingStatus: opts([
    ["planned", "Planned", "muted"],
    ["raised", "Raised", "good"],
  ]),
  mailbox: opts([
    ["personal", "My inbox"],
    ["hello", "hello@"],
    ["accounts", "accounts@"],
    ["crew", "crew@"],
  ]),
  agentRunStatus: opts([
    ["running", "Running", "info"],
    ["succeeded", "Succeeded", "good"],
    ["failed", "Failed", "bad"],
    ["awaiting_approval", "Awaiting approval", "warn"],
  ]),
  backupStatus: opts([
    ["succeeded", "Succeeded", "good"],
    ["failed", "Failed", "bad"],
    ["running", "Running", "info"],
  ]),
  integrationStatus: opts([
    ["connected", "Connected", "good"],
    ["not_connected", "Using built-in data", "muted"],
    ["error", "Error", "bad"],
    ["paused", "Paused", "warn"],
  ]),
} satisfies Record<string, Option[]>;

export type OptionSet = keyof typeof OPTIONS;

/* ------------------------------------------------------------------ */
/* Options the team adds themselves                                    */
/* ------------------------------------------------------------------ */

/**
 * Option sets the team can add to from any dropdown ("+ Add option"). Only
 * sets whose extra values behave sensibly everywhere: a new task status counts
 * as "open", a new edit stage gets its own board column, and so on. Project
 * stage, health, invoice and approval statuses drive dashboards, money and
 * the portals, so they stay fixed.
 */
export const EXTENDABLE_SETS = [
  "taskStatus",
  "priority",
  "phase",
  "editStage",
  "clientKind",
  "contactKind",
  "linkKind",
  "supplierKind",
  "knowledgeKind",
  "equipmentCategory",
] as const satisfies readonly OptionSet[];
export type ExtendableSet = (typeof EXTENDABLE_SETS)[number];

export function isExtendable(set: string | undefined | null): set is ExtendableSet {
  return Boolean(set) && (EXTENDABLE_SETS as readonly string[]).includes(set as string);
}

export type CustomOption = { optionSet: string; value: string; label: string; tone: Tone; position: number };

/**
 * Added options, kept in memory on both the server and the browser. Filled
 * from the customOptions table by the hub layout on every page load, so every
 * label below sees them; a newly added option is added here straight away.
 */
const custom = new Map<string, Option[]>();

export function setCustomOptions(rows: CustomOption[]): void {
  custom.clear();
  for (const row of [...rows].sort((a, b) => a.position - b.position)) {
    custom.set(row.optionSet, [...(custom.get(row.optionSet) ?? []), { value: row.value, label: row.label, tone: row.tone }]);
  }
}

export function addCustomOption(row: CustomOption): void {
  const list = custom.get(row.optionSet) ?? [];
  if (list.some((option) => option.value === row.value)) return;
  custom.set(row.optionSet, [...list, { value: row.value, label: row.label, tone: row.tone }]);
}

/** Built-in options followed by the team's own. */
export function optionsFor(set: OptionSet): Option[] {
  const extra = custom.get(set);
  return extra?.length ? [...(OPTIONS[set] as Option[]), ...extra] : (OPTIONS[set] as Option[]);
}

/** "on_hold" → "On hold": for a stored value with no label (yet). */
export function humanise(value: string): string {
  const text = value.replace(/[_-]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : value;
}

/** A stored value for a new option's label: "On hold!" → "on_hold". */
export function slugForOption(label: string): string {
  return (
    label
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "option"
  );
}

export function optionLabel(set: OptionSet, value: string | null | undefined): string {
  if (!value) return "—";
  return optionsFor(set).find((option) => option.value === value)?.label ?? humanise(value);
}

export function optionTone(set: OptionSet, value: string | null | undefined): Tone {
  if (!value) return "muted";
  return optionsFor(set).find((option) => option.value === value)?.tone ?? "neutral";
}

/** Package tier names differ by template; the stored value is the same three steps. */
export const TIER_NAMES: Record<ProjectTemplate, Record<Tier, string>> = {
  golf: { birdie: "Birdie", eagle: "Eagle", albatross: "Albatross" },
  sports_event: { birdie: "Matchday", eagle: "Tournament", albatross: "Season" },
  hospitality: { birdie: "Showcase", eagle: "Signature", albatross: "Flagship" },
  other: { birdie: "Small", eagle: "Medium", albatross: "Large" },
};

export function tierName(template: ProjectTemplate, tier: Tier | null): string | null {
  return tier ? TIER_NAMES[template][tier] : null;
}
