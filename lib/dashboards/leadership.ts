import type { HubDataSource, Viewer } from "@/lib/data";
import type { IsoDate, LeadStage, Money, ProjectHealth } from "@/lib/data/types";
import {
  HEALTH_LABELS,
  countByStage,
  countByTemplate,
  daysBetween,
  eurTotal,
  invoiceState,
  isActive,
  lastMonths,
  plusDays,
  sumMoney,
  upcomingShoots,
  withinNextDays,
  type CountRow,
  type UpcomingShoot,
} from "./shared";

const LEAD_STAGE_LABELS: Record<Exclude<LeadStage, "won" | "lost">, string> = {
  new: "New",
  qualified: "Qualified",
  brief_received: "Brief received",
  estimate_sent: "Estimate sent",
  negotiating: "Negotiating",
};

export type BudgetRow = {
  projectId: string;
  projectName: string;
  clientName: string;
  health: ProjectHealth | null;
  budget: Money;
  actualCost: Money;
  forecastCost: Money;
  /** Share of budget spent so far, 0 to 100+. */
  spentPct: number;
  /** Forecast margin, as a percentage of budget. Negative means a loss. */
  marginPct: number;
  overBudget: boolean;
};

export type LeadershipDashboard = {
  today: IsoDate;
  kpis: {
    activeProjects: number;
    shootsThisWeek: number;
    invoiced12m: Money;
    outstanding: Money;
    overdue: Money;
    overdueCount: number;
    /** Forecast margin across active projects, weighted by budget. */
    marginPct: number | null;
    happiness: number | null;
    happinessResponses: number;
  };
  projects: {
    byStage: CountRow[];
    byHealth: CountRow[];
    byTemplate: CountRow[];
    total: number;
  };
  finance: {
    paid12m: Money;
    due: Money;
    overdue: Money;
    draft: Money;
    monthly: { key: string; label: string; invoiced: Money; paid: Money }[];
    overdueInvoices: { id: string; number: string; clientName: string; amount: Money; daysOverdue: number }[];
    freelancerPayables: Money[];
  };
  budgets: BudgetRow[];
  happiness: {
    average: number | null;
    responses: number;
    clients: { clientName: string; score: number; comment: string; date: IsoDate }[];
  };
  pipeline: {
    stages: { key: string; label: string; count: number; value: Money }[];
    openValue: Money;
    weightedValue: Money;
    winRate: number | null;
  };
  utilisation: { name: string; role: string; pct: number }[];
  upcomingShoots: UpcomingShoot[];
  agents: {
    runs30d: number;
    spend30d: Money;
    monthlyBudget: Money;
    awaitingApproval: number;
    failed30d: number;
    byAgent: { agent: string; runs: number; spend: Money; budget: Money; pct: number }[];
  };
};

const round1 = (value: number) => Math.round(value * 10) / 10;

export async function getLeadershipDashboard(source: HubDataSource, viewer: Viewer): Promise<LeadershipDashboard> {
  const today = source.today();
  const [
    clients,
    projects,
    financials,
    shootDays,
    bookings,
    invoices,
    freelancerInvoices,
    feedback,
    leads,
    capacity,
    agentRuns,
    agentBudgets,
  ] = await Promise.all([
    source.clients(viewer),
    source.projects(viewer),
    source.projectFinancials(viewer),
    source.shootDays(viewer),
    source.crewBookings(viewer),
    source.invoices(viewer),
    source.freelancerInvoices(viewer),
    source.clientFeedback(viewer),
    source.leads(viewer),
    source.staffCapacity(viewer),
    source.agentRuns(viewer),
    source.agentBudgets(viewer),
  ]);

  const clientName = new Map(clients.map((client) => [client.id, client.name]));
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const active = projects.filter(isActive);
  const yearAgo = plusDays(today, -365);

  // Invoices
  const states = invoices.map((invoice) => ({ invoice, state: invoiceState(invoice, today) }));
  const amountsWhere = (predicate: (entry: (typeof states)[number]) => boolean) =>
    eurTotal(states.filter(predicate).map(({ invoice }) => invoice.amount));
  const overdueEntries = states.filter(({ state }) => state === "overdue");

  const months = lastMonths(today, 6);
  const monthly = months.map((month) => ({
    ...month,
    invoiced: eurTotal(
      invoices.filter((invoice) => invoice.status !== "draft" && invoice.issued.startsWith(month.key)).map((i) => i.amount),
    ),
    paid: eurTotal(invoices.filter((invoice) => invoice.paidOn?.startsWith(month.key)).map((i) => i.amount)),
  }));

  // Budgets and margin
  const budgets: BudgetRow[] = financials
    .map((row) => ({ row, project: projectById.get(row.projectId) }))
    .filter(({ project }) => project && isActive(project))
    .map(({ row, project }) => {
      const budget = row.budget.amountCents;
      return {
        projectId: row.projectId,
        projectName: project!.name,
        clientName: clientName.get(project!.clientId) ?? "",
        health: project!.health,
        budget: row.budget,
        actualCost: row.actualCost,
        forecastCost: row.forecastCost,
        spentPct: budget ? Math.round((row.actualCost.amountCents / budget) * 100) : 0,
        marginPct: budget ? round1(((budget - row.forecastCost.amountCents) / budget) * 100) : 0,
        overBudget: row.forecastCost.amountCents > budget,
      };
    })
    .sort((a, b) => a.marginPct - b.marginPct);
  const budgetTotal = budgets.reduce((sum, row) => sum + row.budget.amountCents, 0);
  const forecastTotal = budgets.reduce((sum, row) => sum + row.forecastCost.amountCents, 0);

  // Client happiness: latest score per client in the last year
  const recentFeedback = feedback.filter((entry) => entry.date >= yearAgo).sort((a, b) => b.date.localeCompare(a.date));
  const latestPerClient = new Map<string, (typeof recentFeedback)[number]>();
  for (const entry of recentFeedback) if (!latestPerClient.has(entry.clientId)) latestPerClient.set(entry.clientId, entry);
  const happinessAverage = recentFeedback.length
    ? round1(recentFeedback.reduce((sum, entry) => sum + entry.score, 0) / recentFeedback.length)
    : null;

  // Pipeline
  const openLeads = leads.filter((lead) => lead.stage !== "won" && lead.stage !== "lost");
  const decided = leads.filter((lead) => lead.stage === "won" || lead.stage === "lost");
  const pipelineStages = (Object.keys(LEAD_STAGE_LABELS) as (keyof typeof LEAD_STAGE_LABELS)[]).map((stage) => {
    const inStage = openLeads.filter((lead) => lead.stage === stage);
    return { key: stage, label: LEAD_STAGE_LABELS[stage], count: inStage.length, value: eurTotal(inStage.map((l) => l.value)) };
  });

  // AI agents, last 30 days
  const monthAgo = plusDays(today, -30);
  const recentRuns = agentRuns.filter((run) => run.date > monthAgo);
  const byAgent = agentBudgets
    .map((budget) => {
      const runs = recentRuns.filter((run) => run.agent === budget.agent);
      const spend = eurTotal(runs.map((run) => run.cost));
      return {
        agent: budget.agent,
        runs: runs.length,
        spend,
        budget: budget.monthlyBudget,
        pct: budget.monthlyBudget.amountCents ? Math.round((spend.amountCents / budget.monthlyBudget.amountCents) * 100) : 0,
      };
    })
    .sort((a, b) => b.spend.amountCents - a.spend.amountCents);

  const healthRows: CountRow[] = (["on_track", "at_risk", "off_track"] as const).map((health) => ({
    key: health,
    label: HEALTH_LABELS[health],
    count: active.filter((project) => project.health === health).length,
  }));

  return {
    today,
    kpis: {
      activeProjects: active.length,
      shootsThisWeek: shootDays.filter((shoot) => withinNextDays(shoot.date, today, 7)).length,
      invoiced12m: amountsWhere(({ invoice, state }) => state !== "draft" && invoice.issued >= yearAgo),
      outstanding: amountsWhere(({ state }) => state === "due" || state === "overdue"),
      overdue: amountsWhere(({ state }) => state === "overdue"),
      overdueCount: overdueEntries.length,
      marginPct: budgetTotal ? round1(((budgetTotal - forecastTotal) / budgetTotal) * 100) : null,
      happiness: happinessAverage,
      happinessResponses: recentFeedback.length,
    },
    projects: {
      byStage: countByStage(projects),
      byHealth: healthRows,
      byTemplate: countByTemplate(projects),
      total: projects.length,
    },
    finance: {
      paid12m: amountsWhere(({ invoice, state }) => state === "paid" && (invoice.paidOn ?? "") >= yearAgo),
      due: amountsWhere(({ state }) => state === "due"),
      overdue: amountsWhere(({ state }) => state === "overdue"),
      draft: amountsWhere(({ state }) => state === "draft"),
      monthly,
      overdueInvoices: overdueEntries
        .map(({ invoice }) => ({
          id: invoice.id,
          number: invoice.number,
          clientName: clientName.get(invoice.clientId) ?? "",
          amount: invoice.amount,
          daysOverdue: daysBetween(invoice.due, today),
        }))
        .sort((a, b) => b.daysOverdue - a.daysOverdue),
      freelancerPayables: sumMoney(
        freelancerInvoices.filter((invoice) => invoice.status !== "paid").map((invoice) => invoice.amount),
      ),
    },
    budgets,
    happiness: {
      average: happinessAverage,
      responses: recentFeedback.length,
      clients: [...latestPerClient.values()].map((entry) => ({
        clientName: clientName.get(entry.clientId) ?? "",
        score: entry.score,
        comment: entry.comment,
        date: entry.date,
      })),
    },
    pipeline: {
      stages: pipelineStages,
      openValue: eurTotal(openLeads.map((lead) => lead.value)),
      weightedValue: {
        currency: "EUR",
        amountCents: Math.round(
          openLeads
            .filter((lead) => lead.value.currency === "EUR")
            .reduce((sum, lead) => sum + (lead.value.amountCents * lead.probability) / 100, 0),
        ),
      },
      winRate: decided.length
        ? Math.round((decided.filter((lead) => lead.stage === "won").length / decided.length) * 100)
        : null,
    },
    utilisation: capacity
      .map((person) => ({
        name: person.name,
        role: person.role,
        pct: person.capacityHours ? Math.round((person.bookedHours / person.capacityHours) * 100) : 0,
      }))
      .sort((a, b) => b.pct - a.pct),
    upcomingShoots: upcomingShoots(shootDays, projects, bookings, today, 14),
    agents: {
      runs30d: recentRuns.length,
      spend30d: eurTotal(recentRuns.map((run) => run.cost)),
      monthlyBudget: eurTotal(agentBudgets.map((budget) => budget.monthlyBudget)),
      awaitingApproval: agentRuns.filter((run) => run.status === "awaiting_approval").length,
      failed30d: recentRuns.filter((run) => run.status === "failed").length,
      byAgent,
    },
  };
}
