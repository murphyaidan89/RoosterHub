import type { Currency } from "@/lib/money";

/**
 * Record shapes the dashboards read. They follow docs/data-model.md, trimmed
 * to the fields the dashboards need. In M1 these become rows from Supabase;
 * until then they come from the fictional sample data in ./sample-data.ts.
 *
 * Money never sits on a record that a non-leadership role can read. Budgets
 * and costs live in `ProjectFinancials`, and crew rates aren't modelled here
 * at all, so "hide the money" is a whole-table rule (easy to enforce with RLS)
 * rather than a column that the UI has to remember to drop.
 */

/** ISO date, YYYY-MM-DD, in Europe/Dublin. */
export type IsoDate = string;

export type Money = { amountCents: number; currency: Currency };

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

export const PROJECT_TEMPLATES = ["golf", "sports_event", "hospitality"] as const;
export type ProjectTemplate = (typeof PROJECT_TEMPLATES)[number];

export type GolfTier = "birdie" | "eagle" | "albatross";

/** Internal judgement of how a project is going. Never shown to clients. */
export type ProjectHealth = "on_track" | "at_risk" | "off_track";

export type Client = {
  id: string;
  name: string;
  kind: "golf" | "hospitality" | "sports";
};

/** Which client company a client login belongs to. */
export type ClientContact = { userId: string; clientId: string };

export type Project = {
  id: string;
  name: string;
  clientId: string;
  template: ProjectTemplate;
  tier: GolfTier | null;
  /** Internal: null for clients and freelancers. */
  producerId: string | null;
  stage: ProjectStage;
  /** Internal: null for clients and freelancers. */
  health: ProjectHealth | null;
  startDate: IsoDate;
  endDate: IsoDate;
  /** Client-facing line on what happens next, e.g. "First cut due 12/12/2026". */
  nextMilestone: string;
};

/** Leadership & Ops only. */
export type ProjectFinancials = {
  projectId: string;
  /** Approved estimate total, i.e. what the client pays. */
  budget: Money;
  /** Costs so far: crew, kit, travel, edit. */
  actualCost: Money;
  /** Costs expected by the end of the project. */
  forecastCost: Money;
};

export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";

export type Task = {
  id: string;
  title: string;
  projectId: string;
  assigneeId: string;
  due: IsoDate;
  status: TaskStatus;
  priority: "low" | "normal" | "high";
};

export type ShootDay = {
  id: string;
  projectId: string;
  date: IsoDate;
  backupDate: IsoDate | null;
  location: string;
  callTime: string; // HH:mm
  weatherRisk: "clear" | "watch" | "poor";
  callSheet: "not_started" | "draft" | "sent";
};

export type Crew = {
  id: string;
  /** Set once the freelancer has a login. */
  userId: string | null;
  name: string;
  role: string;
};

export type CrewBooking = {
  id: string;
  crewId: string;
  shootDayId: string;
  role: string;
  status: "pencil" | "confirmed" | "released";
  /** Pencil holds lapse on this date unless confirmed. */
  holdExpires: IsoDate | null;
};

export type DeliverableStatus = "in_edit" | "internal_review" | "client_review" | "changes" | "approved" | "delivered";

export type Deliverable = {
  id: string;
  projectId: string;
  title: string;
  platform: string;
  due: IsoDate;
  status: DeliverableStatus;
  /** Set when a client review round is open. */
  reviewRound: number | null;
  reviewSentOn: IsoDate | null;
};

/** Stored status; "overdue" is worked out from the due date. */
export type InvoiceStatus = "draft" | "issued" | "paid";

export type Invoice = {
  id: string;
  number: string;
  clientId: string;
  projectId: string;
  amount: Money;
  issued: IsoDate;
  due: IsoDate;
  status: InvoiceStatus;
  paidOn: IsoDate | null;
};

export type FreelancerInvoice = {
  id: string;
  crewId: string;
  projectId: string;
  reference: string;
  amount: Money;
  submitted: IsoDate;
  status: "submitted" | "approved" | "paid" | "queried";
  paidOn: IsoDate | null;
};

/** End-of-project or mid-project check-in from the client, scored 1 to 5. */
export type ClientFeedback = {
  id: string;
  clientId: string;
  projectId: string;
  date: IsoDate;
  score: 1 | 2 | 3 | 4 | 5;
  comment: string;
};

export type LeadStage = "new" | "qualified" | "estimate_sent" | "negotiating" | "won" | "lost";

export type Lead = {
  id: string;
  name: string;
  stage: LeadStage;
  value: Money;
  /** 0 to 100. */
  probability: number;
};

/** Staff capacity for the current week, in hours. */
export type StaffCapacity = {
  userId: string;
  name: string;
  role: string;
  capacityHours: number;
  bookedHours: number;
};

export type AgentRun = {
  id: string;
  agent: string;
  date: IsoDate;
  status: "succeeded" | "failed" | "awaiting_approval";
  cost: Money;
};

export type AgentBudget = { agent: string; monthlyBudget: Money };
