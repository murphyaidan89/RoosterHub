/**
 * The project journey strip (Aidan, 18/12/2026): every project shows where it
 * is from lead to wrap, and the checks each stage needs, so nothing is missed.
 * Pure function: the page passes in what the viewer can see.
 */
export type JourneyStepId = "lead" | "brief" | "estimate" | "pre_production" | "shoot" | "post" | "delivery" | "invoice" | "wrap";
export type JourneyCheck = { label: string; done: boolean; href?: string };
export type JourneyStep = { id: JourneyStepId; label: string; state: "done" | "current" | "upcoming"; checks: JourneyCheck[] };

export const JOURNEY_STEPS: { id: JourneyStepId; label: string }[] = [
  { id: "lead", label: "Lead" },
  { id: "brief", label: "Brief" },
  { id: "estimate", label: "Estimate" },
  { id: "pre_production", label: "Pre-production" },
  { id: "shoot", label: "Shoot" },
  { id: "post", label: "Post" },
  { id: "delivery", label: "Delivery" },
  { id: "invoice", label: "Invoice" },
  { id: "wrap", label: "Wrap" },
];

type Row = Record<string, unknown> & { projectId?: string | null };

export type JourneyInput = {
  project: { id: string; stage: string; summary?: string | null };
  today: string;
  /** Leadership sees estimates, invoices and billing; others don't get those checks. */
  money: boolean;
  leads: Row[];
  briefs: Row[];
  estimates: Row[];
  tasks: Row[];
  shootDays: Row[];
  callSheets: Row[];
  bookings: Row[];
  deliverables: Row[];
  invoices: Row[];
  milestones: Row[];
  signatures?: Row[];
};

/** Where the project's stage puts it on the strip. */
function currentStep(stage: string, input: JourneyInput): JourneyStepId {
  switch (stage) {
    case "lead":
      return "lead";
    case "estimate_sent":
      return "estimate";
    case "pre_production":
      return "pre_production";
    case "shoot_week":
      return "shoot";
    case "post":
      return "post";
    case "delivered": {
      const mine = input.invoices.filter((row) => row.projectId === input.project.id);
      return input.money && mine.some((row) => row.status !== "paid") ? "invoice" : "delivery";
    }
    case "wrapped":
      return "wrap";
    default:
      return "pre_production";
  }
}

export function projectJourney(input: JourneyInput): JourneyStep[] {
  const id = input.project.id;
  const mine = (rows: Row[]) => rows.filter((row) => row.projectId === id);
  const tasks = mine(input.tasks);
  const phaseDone = (phase: string) => {
    const list = tasks.filter((row) => row.phase === phase);
    return { total: list.length, done: list.filter((row) => row.status === "done").length };
  };
  const days = mine(input.shootDays);
  const pastDays = days.filter((row) => String(row.date) < input.today);
  const sheets = mine(input.callSheets);
  const bookings = mine(input.bookings).filter((row) => !row.backup);
  const dels = mine(input.deliverables);
  const invoices = mine(input.invoices);
  const milestones = mine(input.milestones);
  const estimates = mine(input.estimates);
  const signatures = mine(input.signatures ?? []).filter((row) => row.status !== "cancelled");
  const files = (tab: string) => `/projects/${id}?tab=${tab}`;
  const count = (done: number, total: number, noun: string) => `${done} of ${total} ${noun}${total === 1 ? "" : "s"}`;

  const checks: Record<JourneyStepId, JourneyCheck[]> = {
    lead: [{ label: "Lead won", done: mine(input.leads).some((row) => row.stage === "won") || input.project.stage !== "lead" }],
    brief: [{ label: "Brief in", done: mine(input.briefs).length > 0 || Boolean(input.project.summary), href: files("overview") }],
    estimate: input.money
      ? [
          { label: "Estimate approved", done: estimates.some((row) => row.status === "approved") || (estimates.length === 0 && input.project.stage !== "lead" && input.project.stage !== "estimate_sent") },
          ...(signatures.length ? [{ label: "Paperwork signed", done: signatures.every((row) => row.status === "signed"), href: files("files") }] : []),
          { label: "Deposit invoiced", done: milestones.filter((row) => row.kind === "deposit").every((row) => row.status !== "planned" && row.status !== "upcoming") || invoices.some((row) => row.kind === "deposit"), href: "/finance" },
        ]
      : [],
    pre_production: (() => {
      const pre = phaseDone("pre_production");
      return [
        ...(pre.total ? [{ label: count(pre.done, pre.total, "pre-production task") + " done", done: pre.done === pre.total, href: files("tasks") }] : []),
        { label: days.length ? `${days.length} shoot day${days.length === 1 ? "" : "s"} booked` : "Shoot days booked", done: days.length > 0, href: files("shoots") },
        { label: bookings.length ? count(bookings.filter((row) => row.status === "confirmed").length, bookings.length, "crew booking") + " confirmed" : "Crew booked", done: bookings.length > 0 && bookings.every((row) => row.status === "confirmed"), href: files("crew") },
      ];
    })(),
    shoot: [
      { label: days.length ? count(days.filter((day) => sheets.some((sheet) => sheet.shootDayId === day.id && sheet.status === "sent")).length, days.length, "call sheet") + " sent" : "Call sheets sent", done: days.length > 0 && days.every((day) => sheets.some((sheet) => sheet.shootDayId === day.id && sheet.status === "sent")), href: "/production?tab=callsheets" },
      { label: days.length ? count(pastDays.length, days.length, "shoot day") + " shot" : "Shoot days shot", done: days.length > 0 && pastDays.length === days.length, href: files("shoots") },
    ],
    post: [
      { label: dels.length ? count(dels.filter((row) => ["approved", "delivered"].includes(String(row.status))).length, dels.length, "deliverable") + " approved" : "Deliverables planned", done: dels.length > 0 && dels.every((row) => ["approved", "delivered"].includes(String(row.status))), href: files("deliverables") },
    ],
    delivery: [
      { label: dels.length ? count(dels.filter((row) => row.status === "delivered").length, dels.length, "deliverable") + " delivered" : "Deliverables delivered", done: dels.length > 0 && dels.every((row) => row.status === "delivered"), href: files("deliverables") },
    ],
    invoice: input.money
      ? [
          { label: "Final invoice raised", done: invoices.some((row) => row.kind === "final") || (milestones.length > 0 && milestones.every((row) => Boolean(row.invoiceId))), href: "/finance" },
          { label: invoices.length ? count(invoices.filter((row) => row.status === "paid").length, invoices.length, "invoice") + " paid" : "Invoices paid", done: invoices.length > 0 && invoices.every((row) => row.status === "paid"), href: "/finance" },
        ]
      : [],
    wrap: [{ label: "Wrapped and wrap report filed", done: input.project.stage === "wrapped", href: files("wrap") }],
  };

  const current = currentStep(input.project.stage, input);
  const at = JOURNEY_STEPS.findIndex((step) => step.id === current);
  return JOURNEY_STEPS.filter((step) => input.money || (step.id !== "invoice" && step.id !== "estimate")).map((step) => {
    const index = JOURNEY_STEPS.findIndex((candidate) => candidate.id === step.id);
    const state = index < at ? "done" : index === at ? (step.id === "wrap" && input.project.stage === "wrapped" ? "done" : "current") : "upcoming";
    return { ...step, state, checks: checks[step.id] };
  });
}

/** Checks left undone on stages the project has already passed or is on now. */
export function journeyGaps(steps: JourneyStep[]): { step: string; check: JourneyCheck }[] {
  return steps.filter((step) => step.state !== "upcoming").flatMap((step) => step.checks.filter((check) => !check.done).map((check) => ({ step: step.label, check })));
}
