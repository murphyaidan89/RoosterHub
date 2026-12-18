import type { Role } from "@/lib/auth/roles";
import type { Currency } from "@/lib/money";

/**
 * Row shapes for every table in the hub (docs/data-model.md). Field names are
 * camelCase here and snake_case in Postgres; `lib/db/registry.ts` maps one to
 * the other and generates the migration from the same list.
 *
 * Money never sits on a table a non-leadership role can read. Rates, costs,
 * budgets and prices live in their own Leadership-only tables
 * (`crew_rates`, `staff_rates`, `rate_card`, `package_prices`,
 * `project_financials`, `budget_lines`, `estimates`...), so "hide the money"
 * is a whole-table rule that row-level security enforces.
 */

/** ISO date, YYYY-MM-DD, in Europe/Dublin. */
export type IsoDate = string;
/** ISO timestamp. */
export type IsoDateTime = string;

export type Money = { amountCents: number; currency: Currency };

export type ActorType = "person" | "agent";

/** Every record carries these (CLAUDE.md rule 6). */
export type Audit = {
  id: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  createdBy: string | null;
  updatedBy: string | null;
  actorType: ActorType;
};

/* ------------------------------------------------------------------ */
/* Core                                                                */
/* ------------------------------------------------------------------ */

export type Profile = Audit & {
  role: Role;
  fullName: string;
  email: string;
  title: string | null;
  team: string | null;
  phone: string | null;
  /** Client logins belong to one client company. */
  clientId: string | null;
  /** Display name of the company, for client logins. */
  company: string | null;
  active: boolean;
  /** Freelancer logins close 14 days after their last job. */
  accessExpiresAt: IsoDate | null;
  weeklyHours: number;
  twoFactor: boolean;
  lastSignIn: IsoDateTime | null;
};

/** Leadership only. Internal cost rate per staff member. */
export type StaffRate = Audit & { userId: string; dayRate: Money };

export type ClientKind = "golf" | "hospitality" | "sports";

export type BrandKit = {
  colours: string[];
  fonts: string[];
  handles: string[];
  dos: string[];
  donts: string[];
};

export type Client = Audit & {
  name: string;
  kind: ClientKind;
  brands: string[];
  billingAddress: string;
  paymentTermsDays: number;
  currency: Currency;
  accountingId: string | null;
  ownerId: string | null;
  website: string | null;
  brandKit: BrandKit | null;
  /** Month the club's season content is usually shot, for rebooking prompts. */
  seasonMonth: number | null;
};

export type ContactKind = "client" | "venue" | "supplier" | "agency";

export type Contact = Audit & {
  name: string;
  clientId: string | null;
  company: string;
  jobTitle: string | null;
  email: string | null;
  phone: string | null;
  kind: ContactKind;
};

/* ------------------------------------------------------------------ */
/* Sales (Leadership & Ops)                                            */
/* ------------------------------------------------------------------ */

export const LEAD_STAGES = ["new", "qualified", "brief_received", "estimate_sent", "negotiating", "won", "lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export type Lead = Audit & {
  name: string;
  clientId: string | null;
  company: string;
  stage: LeadStage;
  value: Money;
  /** 0 to 100. */
  probability: number;
  source: string;
  expectedStart: IsoDate | null;
  ownerId: string | null;
  template: ProjectTemplate | null;
  tier: Tier | null;
  brief: string | null;
  projectId: string | null;
};

export type EstimateStatus = "draft" | "sent" | "approved" | "rejected";

/** Lines a client may see: description, quantity and sell price only. */
export type EstimateSummaryLine = { description: string; quantity: number; unit: string; total: Money };

export type Estimate = Audit & {
  number: string;
  leadId: string | null;
  projectId: string | null;
  clientId: string;
  title: string;
  version: number;
  status: EstimateStatus;
  currency: Currency;
  markupPct: number;
  vatRatePct: number;
  shootDates: IsoDate[];
  subtotal: Money;
  total: Money;
  /** Client-safe copy of the lines, written when the estimate is saved. */
  summaryLines: EstimateSummaryLine[];
  validUntil: IsoDate | null;
  sentOn: IsoDate | null;
  approvedOn: IsoDate | null;
  capacity: "green" | "amber" | "red" | null;
};

export type RateCategory = "crew" | "kit" | "post" | "licence" | "travel";

export type EstimateLine = Audit & {
  estimateId: string;
  rateCardId: string | null;
  category: RateCategory;
  description: string;
  quantity: number;
  unit: string;
  unitCost: Money;
  unitSell: Money;
  /** Filled at wrap: what it actually cost, for estimate learning. */
  actualQuantity: number | null;
};

export type RateCardItem = Audit & {
  item: string;
  category: RateCategory;
  unit: string;
  cost: Money;
  sell: Money;
  active: boolean;
};

export type PackageDeliverable = { title: string; platform: string; aspect: string; durationSec: number; count: number };

export type Package = Audit & {
  template: ProjectTemplate;
  tier: Tier;
  name: string;
  positioning: string;
  shootDays: number;
  crewRoles: string[];
  deliverables: PackageDeliverable[];
  formats: string[];
  reviewRounds: number;
  turnaroundDays: number;
  extras: string[];
};

/** Leadership only. */
export type PackagePrice = Audit & { packageId: string; price: Money };

export type CaseStudy = Audit & {
  projectId: string;
  title: string;
  summary: string;
  results: string;
  status: "draft" | "with_client" | "approved" | "published";
  publishedUrl: string | null;
};

export type Pitch = Audit & {
  prospect: string;
  kind: "credentials" | "tender";
  due: IsoDate;
  status: "drafting" | "submitted" | "won" | "lost";
  deckUrl: string | null;
  leadId: string | null;
};

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

export const PROJECT_STAGES = [
  "lead",
  "estimate_sent",
  "pre_production",
  "shoot_week",
  "post",
  "delivered",
  "wrapped",
] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

export const PROJECT_TEMPLATES = ["golf", "sports_event", "hospitality", "other"] as const;
export type ProjectTemplate = (typeof PROJECT_TEMPLATES)[number];

export const TIERS = ["birdie", "eagle", "albatross"] as const;
export type Tier = (typeof TIERS)[number];
/** Kept for the dashboards. */
export type GolfTier = Tier;

/** Internal judgement of how a project is going. Never shown to clients. */
export type ProjectHealth = "on_track" | "at_risk" | "off_track";

export type Project = Audit & {
  name: string;
  /** Unique project code, M, the two-digit year and four digits (e.g. M26-4821). Null only until the database patch has run. */
  code: string | null;
  clientId: string;
  template: ProjectTemplate;
  tier: Tier | null;
  /** Internal: null for clients and freelancers. */
  producerId: string | null;
  stage: ProjectStage;
  /** Internal: null for clients and freelancers. */
  health: ProjectHealth | null;
  startDate: IsoDate;
  endDate: IsoDate;
  /** Client-facing line on what happens next, e.g. "First cut due 12/12/2026". */
  nextMilestone: string;
  locationId: string | null;
  summary: string | null;
  driveUrl: string | null;
  frameioUrl: string | null;
  mondayId: string | null;
  reviewRounds: number;
  /** Max rain chance (%) and wind (mph) before a shoot should move. */
  rainLimitPct: number;
  windLimitMph: number;
  archivedAt?: IsoDateTime | null;
};

/** Leadership & Ops only. */
export type ProjectFinancials = Audit & {
  projectId: string;
  /** Approved estimate total, i.e. what the client pays. */
  budget: Money;
  /** Costs so far: crew, kit, travel, edit. */
  actualCost: Money;
  /** Costs expected by the end of the project. */
  forecastCost: Money;
  /**
   * Budget sheet markups, as percentages of the lines' estimate (lib/budget/sheet.ts).
   * Null until the sheet is used. Once a project has budget lines, the sheet sets
   * budget, actualCost and forecastCost.
   */
  feePct: number | null;
  insurancePct: number | null;
};

/** Sections of a project's line-item budget, in the order the sheet shows them. */
export const BUDGET_SECTIONS = ["pre_production", "production", "talent", "equipment", "post", "travel", "licence", "other"] as const;
export type BudgetSection = (typeof BUDGET_SECTIONS)[number];

/**
 * Leadership & Ops only. One line of a project's budget sheet: units × time ×
 * rate gives the estimate (or the estimate is typed in as a lump sum when
 * there's no rate); actual is what it really cost.
 */
export type BudgetLine = Audit & {
  projectId: string;
  /** A BudgetSection. Older rows may still say crew or kit (see lib/budget/sheet.ts). */
  category: string;
  description: string;
  estimate: Money;
  actual: Money;
  sortOrder: number | null;
  units: number | null;
  /** e.g. crew, kit, allow. */
  unitLabel: string | null;
  time: number | null;
  /** e.g. days, hours, each. */
  timeLabel: string | null;
  /** Cost per unit per time. Null means the estimate is a lump sum. */
  rate: Money | null;
  notes: string | null;
  final?: boolean | null;
};

export const PHASES = ["pre_production", "production", "post", "delivery"] as const;
export type Phase = (typeof PHASES)[number];

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export type Task = Audit & {
  title: string;
  projectId: string;
  phase: Phase;
  assigneeId: string | null;
  start: IsoDate | null;
  due: IsoDate | null;
  status: TaskStatus;
  priority: "low" | "normal" | "high";
  parentId: string | null;
  dependsOn: string | null;
  notes: string | null;
  lastConfirmedAt: IsoDateTime | null;
  snoozedUntil: IsoDate | null;
  mondayId: string | null;
};

export type CheckIn = Audit & {
  userId: string;
  kind: "monday" | "friday";
  weekOf: IsoDate;
  status: "pending" | "snoozed" | "done";
  snoozedUntil: IsoDateTime | null;
  completedAt: IsoDateTime | null;
  tasksReviewed: number;
  tasksChanged: number;
};

/* ------------------------------------------------------------------ */
/* Production                                                          */
/* ------------------------------------------------------------------ */

export type Brief = Audit & {
  projectId: string | null;
  /** Briefs from the client portal arrive before a project exists. */
  clientId: string | null;
  title: string;
  objective: string;
  keyMessages: string;
  audience: string;
  mustHaves: string;
  references: string[];
  toneWords: string[];
  platforms: string[];
  budgetRange: string | null;
  submittedBy: string | null;
  status: "new" | "in_review" | "converted";
};

export type Deck = Audit & {
  projectId: string;
  version: number;
  status: "ai_draft" | "in_progress" | "shared" | "client_approved" | "locked";
  shareLink: string | null;
  clientApprovedOn: IsoDate | null;
  lockedBy: string | null;
};

export const DECK_SECTION_STATUSES = ["ai_draft", "in_progress", "client_approved", "locked"] as const;
export type DeckSectionStatus = (typeof DECK_SECTION_STATUSES)[number];

export type DeckSection = Audit & {
  deckId: string;
  projectId: string;
  stage: "concept" | "pre_production" | "shoot_day" | "post";
  kind: string;
  title: string;
  position: number;
  content: string;
  /** How it was first filled: ai = deck agent, live = hub data, team = people. */
  source: "ai" | "live" | "team";
  ownerId: string | null;
  status: DeckSectionStatus;
  clientVisible: boolean;
  crewVisible: boolean;
  /** Leadership only (budget summary). */
  internalOnly: boolean;
};

export type Shot = Audit & {
  projectId: string;
  shootDayId: string | null;
  deliverableId: string | null;
  number: number;
  description: string;
  aspects: string[];
  place: string;
  timeOfDay: string;
  done: boolean;
};

export type Location = Audit & {
  name: string;
  kind: "golf_club" | "hotel" | "venue" | "outdoor" | "studio";
  address: string;
  lat: number;
  lng: number;
  contactName: string | null;
  contactPhone: string | null;
  parking: string | null;
  reportTo: string | null;
  rules: string | null;
  permitNeeded: boolean;
  what3words: string | null;
  nearestAe: string | null;
  notes: string | null;
};

export type WeatherRisk = "clear" | "watch" | "poor";

/** One line of the day; props are what that shot needs (shown on the call sheet). */
export type RunningOrderItem = { time: string; item: string; props?: string };

export type ShootDay = Audit & {
  projectId: string;
  date: IsoDate;
  backupDate: IsoDate | null;
  /** Display name of the place, e.g. "Kilbrannagh, Co. Wicklow". */
  location: string;
  locationId: string | null;
  dayNumber: number;
  callTime: string; // HH:mm
  firstShot: string | null;
  lunch: string | null;
  wrapTime: string | null;
  outdoor: boolean;
  weatherRisk: WeatherRisk;
  callSheet: "not_started" | "draft" | "sent";
  status: "planned" | "confirmed" | "moved" | "wrapped";
  runningOrder: RunningOrderItem[];
  notes: string | null;
};

export type WeatherCheck = Audit & {
  shootDayId: string;
  checkedAt: IsoDateTime;
  window: "72h" | "24h" | "manual";
  summary: string;
  rainPct: number;
  windMph: number;
  breached: boolean;
  recommendation: string;
  action: "none" | "alerted" | "moved" | "kept";
};

export type CallSheet = Audit & {
  shootDayId: string;
  projectId: string;
  version: number;
  status: "draft" | "sent";
  sentAt: IsoDateTime | null;
  recipients: number;
  notes: string | null;
};

export type CallSheetConfirmation = Audit & {
  callSheetId: string;
  crewId: string | null;
  name: string;
  openedAt: IsoDateTime | null;
  confirmedAt: IsoDateTime | null;
};

export type OffloadLog = Audit & {
  shootDayId: string;
  card: string;
  camera: string;
  drives: string[];
  verifiedCopies: number;
  checksumVerified: boolean;
  byName: string;
  at: IsoDateTime;
  cleared: boolean;
};

export type Incident = Audit & {
  shootDayId: string;
  kind: "accident" | "near_miss" | "damage" | "other";
  description: string;
  peopleInvolved: string | null;
  followUp: string | null;
  closed: boolean;
  reportedBy: string;
};

export type Equipment = Audit & {
  name: string;
  category: "camera" | "lens" | "drone" | "sound" | "grip" | "lighting";
  owned: boolean;
  serial: string | null;
  status: "available" | "booked" | "maintenance";
};

export type KitBooking = Audit & {
  equipmentId: string;
  shootDayId: string;
  projectId: string;
  broughtBy: string | null;
};

/* ------------------------------------------------------------------ */
/* Crew                                                                */
/* ------------------------------------------------------------------ */

export type Crew = Audit & {
  /** Set once the freelancer has a login. */
  userId: string | null;
  name: string;
  /** Main role. */
  role: string;
  roles: string[];
  baseTown: string;
  lat: number;
  lng: number;
  travelRadiusMiles: number;
  email: string | null;
  phone: string | null;
  kit: string[];
  showreelUrl: string | null;
  rating: number | null;
  docsStatus: "complete" | "missing" | "expiring";
  experience: string[];
  source: string;
  gdprConsent: boolean;
  accessExpires: IsoDate | null;
};

/** Leadership & Ops only. */
export type CrewRate = Audit & { crewId: string; dayRate: Money };

export type CrewAvailability = Audit & {
  crewId: string;
  date: IsoDate;
  status: "available" | "unavailable";
  note: string | null;
};

export type CrewBooking = Audit & {
  crewId: string;
  shootDayId: string;
  projectId: string;
  role: string;
  status: "pencil" | "confirmed" | "released" | "declined";
  /** Pencil holds lapse on this date unless confirmed. */
  holdExpires: IsoDate | null;
  /** True for the hold on the backup date. */
  backup: boolean;
};

export type CrewSearch = Audit & {
  projectId: string | null;
  centreName: string;
  lat: number;
  lng: number;
  radiusMiles: number;
  roles: string[];
  dates: IsoDate[];
  runBy: string | null;
  status: "running" | "complete" | "failed";
  summary: string | null;
  agentRunId: string | null;
};

export type CrewSearchResult = Audit & {
  searchId: string;
  crewId: string | null;
  name: string;
  role: string;
  baseTown: string;
  distanceMiles: number;
  inDatabase: boolean;
  availability: "free" | "pencilled" | "booked" | "unknown";
  email: string | null;
  phone: string | null;
  portfolioUrl: string | null;
  experience: string;
  workedWithUs: boolean;
  sourceUrl: string;
  rank: number;
  note: string | null;
  flags: string[];
  action: "none" | "added" | "pencilled" | "emailed";
};

export type Supplier = Audit & {
  name: string;
  kind: "rental" | "studio" | "catering" | "transport" | "other";
  contactName: string | null;
  email: string | null;
  phone: string | null;
  town: string;
  notes: string | null;
};

/* ------------------------------------------------------------------ */
/* Post                                                                */
/* ------------------------------------------------------------------ */

export type DeliverableStatus = "in_edit" | "internal_review" | "client_review" | "changes" | "approved" | "delivered";

export const EDIT_STAGES = ["ingest", "assembly", "rough_cut", "fine_cut", "grade_sound", "final", "delivered"] as const;
export type EditStage = (typeof EDIT_STAGES)[number];

export type Deliverable = Audit & {
  projectId: string;
  title: string;
  platform: string;
  aspect: string;
  durationSec: number;
  captions: boolean;
  version: number;
  due: IsoDate;
  status: DeliverableStatus;
  editStage: EditStage;
  editorId: string | null;
  /** Set when a client review round is open. */
  reviewRound: number | null;
  reviewSentOn: IsoDate | null;
  internalApprovedBy: string | null;
  qcPassed: boolean;
  aiAssisted: boolean;
  fileUrl: string | null;
};

export type ReviewStatus = "internal_review" | "awaiting_client" | "changes_requested" | "approved";

export type ReviewRound = Audit & {
  deliverableId: string;
  projectId: string;
  round: number;
  frameioUrl: string;
  frameioId: string;
  status: ReviewStatus;
  sentOn: IsoDate | null;
  internalSignedOffBy: string | null;
  decidedBy: string | null;
  decidedOn: IsoDate | null;
  tasksCreated: boolean;
};

export type ReviewComment = Audit & {
  roundId: string;
  projectId: string;
  author: string;
  timecode: string;
  body: string;
  resolved: boolean;
  taskId: string | null;
};

export type FootageClip = Audit & {
  projectId: string;
  title: string;
  url: string;
  tags: string[];
  shotType: string;
  timeOfDay: string;
  season: string;
  owner: "rooster" | "client" | "shared";
  usage: string;
  expires: IsoDate | null;
  reusable: boolean;
  aiTagged: boolean;
};

export type Licence = Audit & {
  projectId: string | null;
  asset: string;
  source: string;
  kind: string;
  territories: string;
  start: IsoDate;
  expires: IsoDate | null;
};

/* ------------------------------------------------------------------ */
/* Finance (Leadership & Ops; portals see their own)                   */
/* ------------------------------------------------------------------ */

/** Stored status; "overdue" is worked out from the due date. */
export type InvoiceStatus = "draft" | "issued" | "paid";

export type Invoice = Audit & {
  number: string;
  clientId: string;
  projectId: string;
  kind: "deposit" | "milestone" | "final";
  amount: Money;
  vatRatePct: number;
  issued: IsoDate;
  due: IsoDate;
  status: InvoiceStatus;
  paidOn: IsoDate | null;
  accountingId: string | null;
  lastReminderOn: IsoDate | null;
};

export type BillingMilestone = Audit & {
  projectId: string;
  kind: "deposit" | "milestone" | "final";
  label: string;
  pct: number;
  amount: Money;
  due: IsoDate;
  status: "planned" | "raised";
  invoiceId: string | null;
};

export type FreelancerInvoice = Audit & {
  crewId: string;
  projectId: string;
  bookingId: string | null;
  reference: string;
  description: string | null;
  amount: Money;
  submitted: IsoDate;
  status: "submitted" | "approved" | "paid" | "queried";
  approvedBy: string | null;
  paidOn: IsoDate | null;
};

export type PurchaseOrder = Audit & {
  number: string;
  supplier: string;
  projectId: string;
  category: RateCategory;
  amount: Money;
  status: "draft" | "approved" | "invoiced" | "paid";
};

export type Expense = Audit & {
  userId: string;
  projectId: string | null;
  category: "travel" | "meals" | "kit" | "parking" | "other";
  description: string;
  amount: Money;
  date: IsoDate;
  receiptUrl: string | null;
  status: "submitted" | "approved" | "rejected" | "paid";
};

export type UsageBuyout = Audit & {
  clientId: string;
  deliverableId: string | null;
  asset: string;
  media: "paid" | "organic" | "both";
  territory: string;
  start: IsoDate;
  expires: IsoDate;
  renewalFee: Money;
  status: "active" | "expiring" | "expired" | "renewed";
};

export type Contract = Audit & {
  party: string;
  partyKind: "client" | "crew" | "supplier";
  kind: "msa" | "sow" | "freelancer" | "nda";
  clientId: string | null;
  crewId: string | null;
  signed: IsoDate | null;
  renewal: IsoDate | null;
  fileUrl: string | null;
};

/** End-of-project or mid-project check-in from the client, scored 1 to 5. */
export type ClientFeedback = Audit & {
  clientId: string;
  projectId: string;
  date: IsoDate;
  score: 1 | 2 | 3 | 4 | 5;
  comment: string;
};

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

export type TimeEntry = Audit & {
  userId: string;
  projectId: string;
  taskId: string | null;
  date: IsoDate;
  hours: number;
  billable: boolean;
  note: string | null;
};

export type Leave = Audit & {
  userId: string;
  kind: "annual" | "sick" | "training" | "other";
  start: IsoDate;
  end: IsoDate;
  status: "requested" | "approved" | "declined";
  approverId: string | null;
  note: string | null;
};

/** Resource planner: who (staff, crew or kit) is on which project, when. */
/** A link on a project: brief docs, references, decks, assets, folders. Links only, no files (rule 3). */
export type SignatureKind = "estimate" | "sow" | "freelancer_agreement" | "talent_release" | "location_release" | "other";
export type SignatureStatus = "draft" | "sent" | "viewed" | "signed" | "declined" | "cancelled";

export type SignatureRequest = Audit & {
  projectId: string | null;
  clientId: string | null;
  crewId: string | null;
  kind: SignatureKind;
  title: string;
  signerName: string;
  signerEmail: string;
  documentUrl: string | null;
  status: SignatureStatus;
  /** Secret in the signing link; only the signer has it. */
  token: string;
  /** "hub" signs on the hub's own page; a named service when one is connected. */
  provider: string;
  externalId: string | null;
  sentAt: IsoDateTime | null;
  viewedAt: IsoDateTime | null;
  signedAt: IsoDateTime | null;
  signedName: string | null;
  signerIp: string | null;
  note: string | null;
};

export type ProjectLink = Audit & {
  projectId: string;
  label: string;
  url: string;
  kind: string;
};

export type ProjectFile = Audit & {
  projectId: string;
  label: string;
  fileName: string;
  /** Path inside the hub-files bucket. */
  filePath: string;
  contentType: string;
  sizeBytes: number;
  /** Call sheet files the hub made, or what someone attached (brief, reference, doc, contract, other). */
  kind: "call_sheet_pdf" | "call_sheet_docx" | "file" | "brief" | "reference" | "doc" | "contract" | "deck" | "other";
  callSheetId: string | null;
  /** The copy in the project's Google Drive folder, when one was made. */
  driveUrl: string | null;
};

export type CallSheetTemplate = Audit & {
  name: string;
  fileName: string;
  filePath: string;
  /** The {{placeholders}} found in the file. */
  fields: string[];
  isDefault: boolean;
};

export type Assignment = Audit & {
  kind: "staff" | "crew" | "kit";
  personId: string;
  personName: string;
  projectId: string;
  start: IsoDate;
  end: IsoDate;
  hoursPerDay: number;
  note: string | null;
};

/* ------------------------------------------------------------------ */
/* Knowledge, inbox                                                    */
/* ------------------------------------------------------------------ */

export type KnowledgeDoc = Audit & {
  title: string;
  kind: "sop" | "template" | "retro" | "brief" | "spec" | "trend";
  body: string;
  tags: string[];
  crewVisible: boolean;
  ownerId: string | null;
};

export type EmailThread = Audit & {
  subject: string;
  fromName: string;
  fromEmail: string;
  mailbox: "personal" | "hello" | "accounts" | "crew";
  ownerId: string | null;
  snippet: string;
  body: string;
  receivedAt: IsoDateTime;
  clientId: string | null;
  projectId: string | null;
  unread: boolean;
  needsReply: boolean;
  /** Written by the email agent; labelled as AI. */
  summary: string | null;
  draftReply: string | null;
  status: "open" | "replied" | "archived";
};

/* ------------------------------------------------------------------ */
/* System                                                              */
/* ------------------------------------------------------------------ */

export type AgentRunStatus = "running" | "succeeded" | "failed" | "awaiting_approval";

export type AgentRun = Audit & {
  agent: string;
  /** Display name, kept for the dashboards. */
  agentName: string;
  trigger: "schedule" | "manual" | "event";
  date: IsoDate;
  startedAt: IsoDateTime;
  finishedAt: IsoDateTime | null;
  status: AgentRunStatus;
  model: string;
  mock: boolean;
  inputRef: string | null;
  output: string | null;
  tokens: number;
  cost: Money;
  approvalId: string | null;
  requestedBy: string | null;
};

export type AutonomyLevel = 1 | 2 | 3;

/** Leadership & Ops only. Overrides an agent's config: pause, level, model, budget. */
export type AgentSetting = Audit & {
  agent: string;
  paused: boolean;
  level: AutonomyLevel;
  model: string;
  monthlyBudget: Money;
};

/** An agent added from Settings → Agents. agentKey is its id in agent_runs and agent_settings. */
export type CustomAgent = Audit & {
  agentKey: string;
  name: string;
  purpose: string;
  prompt: string;
  model: string;
  level: AutonomyLevel;
  tools: string[];
  touchesMoneyOrMessages: boolean;
  monthlyBudget: Money;
  owner: string;
};

export type ApprovalKind =
  | "email"
  | "crew_email"
  | "client_message"
  | "call_sheet"
  | "estimate"
  | "invoice_reminder"
  | "freelancer_invoice"
  | "move_shoot"
  | "status_change"
  | "deck"
  | "review_tasks"
  | "purchase"
  | "rights"
  | "signature";

export type Approval = Audit & {
  agent: string | null;
  runId: string | null;
  kind: ApprovalKind;
  title: string;
  summary: string;
  /** What will be sent or changed. Shape depends on kind. */
  payload: Record<string, unknown>;
  recordTable: string | null;
  recordId: string | null;
  projectId: string | null;
  /** Who should decide: "staff" (any staff) or "leadership" (money, rights). */
  audience: "staff" | "leadership";
  assigneeId: string | null;
  status: "pending" | "approved" | "rejected";
  decidedBy: string | null;
  decidedAt: IsoDateTime | null;
  aiGenerated: boolean;
};

export type Notification = Audit & {
  userId: string;
  kind: "mention" | "approval" | "review" | "overdue" | "agent" | "reminder" | "weather" | "system";
  title: string;
  body: string | null;
  href: string | null;
  readAt: IsoDateTime | null;
  aiGenerated: boolean;
};

export type ActivityEntry = Audit & {
  recordTable: string;
  recordId: string;
  projectId: string | null;
  action: "created" | "updated" | "deleted" | "approved" | "rejected" | "sent" | "agent";
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  actorId: string | null;
  actorName: string;
  summary: string;
};

export type Comment = Audit & {
  recordTable: string;
  recordId: string;
  projectId: string | null;
  authorId: string | null;
  authorName: string;
  body: string;
  /** "client" comments are visible in the client portal; "internal" never are. */
  audience: "internal" | "client";
  mentions: string[];
};

export type SavedView = Audit & {
  userId: string;
  tableKey: string;
  name: string;
  shared: boolean;
  config: Record<string, unknown>;
};

/** An option the team added to a dropdown (lib/labels EXTENDABLE_SETS). */
export type WorkspaceSetting = Audit & {
  key: string;
  value: unknown;
};

export type CustomOptionRow = Audit & {
  optionSet: string;
  value: string;
  label: string;
  tone: "neutral" | "good" | "warn" | "bad" | "muted" | "info" | "accent";
  position: number;
};

export type Backup = Audit & {
  runAt: IsoDateTime;
  kind: "weekly" | "manual";
  status: "succeeded" | "failed" | "running";
  sizeMb: number;
  tables: number;
  rows: number;
  checksum: string | null;
  driveUrl: string | null;
  secondCopyUrl: string | null;
  verified: boolean;
  note: string | null;
};

export type Integration = Audit & {
  key: string;
  name: string;
  purpose: string;
  status: "connected" | "not_connected" | "error" | "paused";
  lastSyncAt: IsoDateTime | null;
  error: string | null;
  envKeys: string[];
};

export type RestoreTest = Audit & {
  date: IsoDate;
  byName: string;
  backupId: string | null;
  result: "passed" | "failed";
  note: string | null;
};

/** Used by staffCapacity on the dashboards (derived, not stored). */
export type StaffCapacity = {
  userId: string;
  name: string;
  role: string;
  capacityHours: number;
  bookedHours: number;
};

/** Kept for the dashboards: derived from agent settings. */
export type AgentBudget = { agent: string; monthlyBudget: Money };
