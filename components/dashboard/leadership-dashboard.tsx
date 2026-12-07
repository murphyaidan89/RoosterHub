import { Bot, Star } from "lucide-react";

import { formatDate } from "@/lib/dates";
import type { LeadershipDashboard as Data } from "@/lib/dashboards/leadership";
import type { ProjectHealth } from "@/lib/data/types";
import { HEALTH_LABELS } from "@/lib/dashboards/shared";
import { cn } from "@/lib/utils";
import {
  BarList,
  DashboardGrid,
  Empty,
  List,
  ListRow,
  Meter,
  MonthBars,
  Panel,
  Pill,
  StatRow,
  StatTile,
  money,
  moneyExact,
  moneyList,
  type PillTone,
} from "./parts";
import { UpcomingShootsList } from "./upcoming-shoots";

export const HEALTH_TONE: Record<ProjectHealth, PillTone> = { on_track: "good", at_risk: "warn", off_track: "bad" };

function Stars({ score }: { score: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${score} out of 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={cn("size-3.5", i < score ? "fill-brand text-brand" : "text-border")} aria-hidden />
      ))}
    </span>
  );
}

export function LeadershipDashboard({ data }: { data: Data }) {
  const { kpis, projects, finance, budgets, happiness, pipeline, utilisation, agents } = data;
  const marginTone = kpis.marginPct === null ? "default" : kpis.marginPct < 20 ? "bad" : kpis.marginPct < 30 ? "warn" : "good";

  return (
    <div data-testid="leadership-dashboard">
      <StatRow columns={5}>
        <StatTile
          testId="kpi-active-projects"
          label="Active projects"
          value={kpis.activeProjects}
          hint={`${kpis.shootsThisWeek} shoot ${kpis.shootsThisWeek === 1 ? "day" : "days"} this week`}
        />
        <StatTile
          testId="kpi-invoiced"
          label="Invoiced · 12 months"
          value={money(kpis.invoiced12m)}
          hint={`${money(kpis.outstanding)} still to come in`}
        />
        <StatTile
          testId="kpi-overdue"
          label="Overdue"
          value={money(kpis.overdue)}
          hint={kpis.overdueCount ? `${kpis.overdueCount} ${kpis.overdueCount === 1 ? "invoice" : "invoices"} past due` : "Nothing overdue"}
          tone={kpis.overdueCount ? "bad" : "good"}
        />
        <StatTile
          testId="kpi-margin"
          label="Forecast margin"
          value={kpis.marginPct === null ? "–" : `${kpis.marginPct}%`}
          hint="Across active projects"
          tone={marginTone}
        />
        <StatTile
          testId="kpi-happiness"
          label="Client happiness"
          value={kpis.happiness === null ? "–" : `${kpis.happiness} / 5`}
          hint={`From ${kpis.happinessResponses} check-ins this year`}
          tone={kpis.happiness !== null && kpis.happiness < 4 ? "warn" : "good"}
        />
      </StatRow>

      <DashboardGrid>
        <Panel
          className="lg:col-span-3"
          title="Projects by stage"
          description={`${projects.total} projects, from first lead to wrapped`}
          href="/projects"
          testId="panel-stages"
        >
          <BarList rows={projects.byStage.map((row) => ({ key: row.key, label: row.label, value: row.count }))} />
        </Panel>

        <Panel className="lg:col-span-3" title="How active projects are going" description="Producer's call on each project" href="/projects">
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-3 gap-3">
              {projects.byHealth.map((row) => (
                <div key={row.key} className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
                  <Pill tone={HEALTH_TONE[row.key as ProjectHealth]}>{row.label}</Pill>
                  <span className="text-2xl font-semibold tabular-nums">{row.count}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">By type</span>
              <BarList rows={projects.byTemplate.map((row) => ({ key: row.key, label: row.label, value: row.count }))} />
            </div>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-4"
          title="Invoiced by month"
          description="Last six months. Hover a bar for what was paid."
          href="/finance"
          testId="panel-revenue"
        >
          <MonthBars
            months={finance.monthly.map((month) => ({
              key: month.key,
              label: month.label,
              value: month.invoiced.amountCents,
              display: money(month.invoiced),
              tooltip: `${month.label}: ${money(month.invoiced)} invoiced, ${money(month.paid)} paid`,
            }))}
          />
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t pt-4 text-sm sm:grid-cols-4">
            {[
              { label: "Paid · 12 months", value: money(finance.paid12m) },
              { label: "Due, not yet late", value: money(finance.due) },
              { label: "Overdue", value: money(finance.overdue), bad: finance.overdue.amountCents > 0 },
              { label: "Drafts to send", value: money(finance.draft) },
            ].map((item) => (
              <div key={item.label} className="flex flex-col gap-1">
                <dt className="text-xs text-muted-foreground">{item.label}</dt>
                <dd className={cn("font-semibold tabular-nums", item.bad && "text-destructive")}>{item.value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel
          className="lg:col-span-2"
          title="Overdue invoices"
          description={`Crew invoices to pay: ${moneyList(finance.freelancerPayables)}`}
          href="/finance"
          testId="panel-overdue"
        >
          {finance.overdueInvoices.length ? (
            <List>
              {finance.overdueInvoices.map((invoice) => (
                <ListRow
                  key={invoice.id}
                  title={invoice.clientName}
                  meta={invoice.number}
                  aside={
                    <>
                      <span className="font-medium tabular-nums">{money(invoice.amount)}</span>
                      <Pill tone="bad">{invoice.daysOverdue} days late</Pill>
                    </>
                  }
                />
              ))}
            </List>
          ) : (
            <Empty>Nothing overdue. Lovely.</Empty>
          )}
        </Panel>

        <Panel
          className="lg:col-span-6"
          title="Budget against actual"
          description="Active projects, worst forecast margin first"
          href="/reports"
          testId="panel-budgets"
        >
          <div className="-mx-5 overflow-x-auto px-5">
            <table className="w-full min-w-[44rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="pb-3 font-medium">Project</th>
                  <th className="pb-3 text-right font-medium">Budget</th>
                  <th className="pb-3 text-right font-medium">Spent</th>
                  <th className="w-40 pb-3 pl-4 font-medium">Spent of budget</th>
                  <th className="pb-3 text-right font-medium">Forecast cost</th>
                  <th className="pb-3 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {budgets.map((row) => (
                  <tr key={row.projectId} data-testid="budget-row">
                    <td className="py-3 pr-4">
                      <div className="flex flex-col gap-1">
                        <span className="font-medium">{row.projectName}</span>
                        {row.health && <Pill tone={HEALTH_TONE[row.health]}>{HEALTH_LABELS[row.health]}</Pill>}
                      </div>
                    </td>
                    <td className="py-3 text-right tabular-nums">{money(row.budget)}</td>
                    <td className="py-3 text-right tabular-nums">{money(row.actualCost)}</td>
                    <td className="py-3 pl-4">
                      <div className="flex items-center gap-2">
                        <Meter pct={row.spentPct} warnAt={85} label={`${row.projectName}: ${row.spentPct}% of budget spent`} />
                        <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{row.spentPct}%</span>
                      </div>
                    </td>
                    <td className="py-3 text-right tabular-nums">{money(row.forecastCost)}</td>
                    <td className="py-3 text-right">
                      {row.overBudget ? (
                        <Pill tone="bad">Over budget · {row.marginPct}%</Pill>
                      ) : (
                        <span className={cn("font-medium tabular-nums", row.marginPct < 25 && "text-destructive")}>
                          {row.marginPct}%
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-3"
          title="Client happiness"
          description={happiness.average === null ? "No check-ins yet" : `Average ${happiness.average} / 5 from ${happiness.responses} check-ins this year. Latest per client:`}
          href="/sales"
          testId="panel-happiness"
        >
          <List>
            {happiness.clients.map((entry) => (
              <ListRow
                key={entry.clientName}
                title={entry.clientName}
                meta={`“${entry.comment}” · ${formatDate(entry.date)}`}
                aside={
                  <>
                    <Stars score={entry.score} />
                    {entry.score <= 3 && <Pill tone="warn">Check in</Pill>}
                  </>
                }
              />
            ))}
          </List>
        </Panel>

        <Panel
          className="lg:col-span-3"
          title="Sales pipeline"
          description={`${money(pipeline.openValue)} open · ${money(pipeline.weightedValue)} weighted by likelihood${
            pipeline.winRate === null ? "" : ` · ${pipeline.winRate}% win rate`
          }`}
          href="/sales"
          testId="panel-pipeline"
        >
          <BarList
            rows={pipeline.stages.map((stage) => ({
              key: stage.key,
              label: stage.label,
              value: stage.value.amountCents,
              detail: `${stage.count} ${stage.count === 1 ? "lead" : "leads"}`,
            }))}
            format={(cents) => money({ amountCents: cents, currency: "EUR" })}
          />
        </Panel>

        <Panel className="lg:col-span-3" title="Upcoming shoots" description="Next 14 days" href="/production" testId="panel-shoots">
          <UpcomingShootsList shoots={data.upcomingShoots} />
        </Panel>

        <Panel className="lg:col-span-3" title="Team this week" description="Hours booked against capacity" href="/resource-planner" testId="panel-utilisation">
          <ul className="flex flex-col gap-4">
            {utilisation.map((person) => (
              <li key={person.name} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span>
                    <span className="font-medium">{person.name}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{person.role}</span>
                  </span>
                  <span className="flex items-center gap-2 tabular-nums">
                    {person.pct > 100 && <Pill tone="bad">Over capacity</Pill>}
                    {person.pct}%
                  </span>
                </div>
                <Meter pct={person.pct} label={`${person.name}: ${person.pct}% booked`} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          className="lg:col-span-6"
          title="AI agents"
          description={`Last 30 days: ${agents.runs30d} runs, ${moneyExact(agents.spend30d)} of a ${money(agents.monthlyBudget)} monthly budget`}
          href="/admin"
          testId="panel-agents"
        >
          <div className="mb-5 flex flex-wrap gap-2">
            <Pill tone={agents.awaitingApproval ? "warn" : "good"}>
              {agents.awaitingApproval} {agents.awaitingApproval === 1 ? "draft" : "drafts"} waiting for approval
            </Pill>
            <Pill tone={agents.failed30d ? "bad" : "good"}>
              {agents.failed30d} failed {agents.failed30d === 1 ? "run" : "runs"}
            </Pill>
          </div>
          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {agents.byAgent.map((agent) => (
              <li key={agent.agent} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Bot className="size-3.5 text-muted-foreground" aria-hidden />
                    {agent.agent}
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {moneyExact(agent.spend)} of {money(agent.budget)}
                  </span>
                </div>
                <Meter pct={agent.pct} warnAt={80} label={`${agent.agent}: ${agent.pct}% of budget`} />
                <span className="text-xs text-muted-foreground">{agent.runs} runs</span>
              </li>
            ))}
          </ul>
        </Panel>
      </DashboardGrid>
    </div>
  );
}
