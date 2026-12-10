import type { HubDataSource, Viewer } from "@/lib/data";
import type { IsoDate, Money, ProjectStage } from "@/lib/data/types";
import { daysBetween, eurTotal, invoiceState, type InvoiceState } from "./shared";

/**
 * Client portal home. Only the client's own company's projects, reviews and
 * invoices. No costs, budgets, margins, internal health or staff names.
 */

/** The steps a client sees. Internal stages fold into these. */
export const CLIENT_STEPS = ["Planning", "Shoot", "Edit", "Delivered"] as const;
export type ClientStep = (typeof CLIENT_STEPS)[number];

const STEP_FOR_STAGE: Record<ProjectStage, ClientStep> = {
  lead: "Planning",
  estimate_sent: "Planning",
  pre_production: "Planning",
  shoot_week: "Shoot",
  post: "Edit",
  delivered: "Delivered",
  wrapped: "Delivered",
};

export type ClientDashboard = {
  today: IsoDate;
  kpis: {
    activeProjects: number;
    awaitingReview: number;
    paid: Money;
    outstanding: Money;
    overdue: Money;
    overdueCount: number;
  };
  projects: {
    id: string;
    name: string;
    step: ClientStep;
    stepIndex: number;
    complete: boolean;
    nextMilestone: string;
    endDate: IsoDate;
  }[];
  reviews: { id: string; title: string; projectName: string; round: number; sentOn: IsoDate | null; due: IsoDate }[];
  invoices: {
    id: string;
    number: string;
    projectName: string;
    amount: Money;
    issued: IsoDate;
    due: IsoDate;
    state: Exclude<InvoiceState, "draft">;
    paidOn: IsoDate | null;
    daysOverdue: number;
  }[];
  shoots: { id: string; date: IsoDate; backupDate: IsoDate | null; location: string; projectName: string }[];
};

export async function getClientDashboard(source: HubDataSource, viewer: Viewer): Promise<ClientDashboard> {
  const today = source.today();
  const [projects, deliverables, invoices, shootDays] = await Promise.all([
    source.projects(viewer),
    source.deliverables(viewer),
    source.invoices(viewer),
    source.shootDays(viewer),
  ]);

  const projectName = new Map(projects.map((project) => [project.id, project.name]));
  const reviews = deliverables
    .filter((deliverable) => deliverable.status === "client_review")
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((deliverable) => ({
      id: deliverable.id,
      title: deliverable.title,
      projectName: projectName.get(deliverable.projectId) ?? "",
      round: deliverable.reviewRound ?? 1,
      sentOn: deliverable.reviewSentOn,
      due: deliverable.due,
    }));

  const clientInvoices = invoices
    .map((invoice) => ({ invoice, state: invoiceState(invoice, today) }))
    .filter((entry): entry is { invoice: (typeof invoices)[number]; state: Exclude<InvoiceState, "draft"> } => entry.state !== "draft")
    .sort((a, b) => b.invoice.issued.localeCompare(a.invoice.issued))
    .map(({ invoice, state }) => ({
      id: invoice.id,
      number: invoice.number,
      projectName: projectName.get(invoice.projectId) ?? "",
      amount: invoice.amount,
      issued: invoice.issued,
      due: invoice.due,
      state,
      paidOn: invoice.paidOn,
      daysOverdue: state === "overdue" ? daysBetween(invoice.due, today) : 0,
    }));
  const total = (state: InvoiceState) => eurTotal(clientInvoices.filter((i) => i.state === state).map((i) => i.amount));

  const visible = projects.filter((project) => project.stage !== "lead" && project.stage !== "estimate_sent");
  const order = (step: ClientStep) => CLIENT_STEPS.indexOf(step);

  return {
    today,
    kpis: {
      activeProjects: visible.filter((project) => project.stage !== "wrapped").length,
      awaitingReview: reviews.length,
      paid: total("paid"),
      outstanding: eurTotal(clientInvoices.filter((i) => i.state !== "paid").map((i) => i.amount)),
      overdue: total("overdue"),
      overdueCount: clientInvoices.filter((invoice) => invoice.state === "overdue").length,
    },
    projects: visible
      .map((project) => {
        const step = STEP_FOR_STAGE[project.stage];
        return {
          id: project.id,
          name: project.name,
          step,
          stepIndex: order(step),
          complete: project.stage === "wrapped",
          nextMilestone: project.nextMilestone,
          endDate: project.endDate,
        };
      })
      .sort((a, b) => Number(a.complete) - Number(b.complete) || a.endDate.localeCompare(b.endDate)),
    reviews,
    invoices: clientInvoices,
    shoots: shootDays
      .filter((shoot) => shoot.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((shoot) => ({
        id: shoot.id,
        date: shoot.date,
        backupDate: shoot.backupDate,
        location: shoot.location,
        projectName: projectName.get(shoot.projectId) ?? "",
      })),
  };
}
