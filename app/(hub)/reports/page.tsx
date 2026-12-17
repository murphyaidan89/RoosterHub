import type { Metadata } from "next";
import Link from "next/link";

import { AGENTS } from "@/agents";
import { BarList, Empty, List, ListRow, Meter, Panel, StatRow, StatTile } from "@/components/dashboard/parts";
import { StatusPill } from "@/components/data/pill";
import { guardSection } from "@/components/page/no-access";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { staffCapacityThisWeek } from "@/lib/data/store-source";
import { isoInDays } from "@/lib/dates";
import { settleLegacyBudgetSheets } from "@/lib/budget/sync";
import { getStore } from "@/lib/db";
import { lookups, staffHub } from "@/lib/hub";
import { OPTIONS } from "@/lib/labels";
import { formatMoney, formatMoneyWhole } from "@/lib/money";

export const metadata: Metadata = { title: "Reports" };

/** Rough minutes a person would spend on each agent's job by hand, for AI return on investment. */
const MINUTES_SAVED: Record<string, number> = {
  digest: 10,
  estimate: 90,
  deck: 180,
  "crew-finder": 120,
  weather: 20,
  "call-sheet": 60,
  "review-feedback": 30,
  reminders: 5,
  "task-accuracy": 5,
  email: 8,
  "invoice-chaser": 10,
  growth: 30,
  "ask-hub": 5,
};
const HOURLY_COST_CENTS = 4500;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const blocked = guardSection(hub, "reports");
  if (blocked) return blocked;
  await settleLegacyBudgetSheets(getStore(), hub.actor).catch(() => 0);
  const { tab = "health" } = await searchParams;
  const names = await lookups(hub);
  const [projects, tasks, leads, financials, runs, approvals, deliverables, rounds, checkIns, profiles, assignments, leave, feedback] = await Promise.all([
    hub.load("projects"),
    hub.load("tasks"),
    hub.load("leads"),
    hub.load("projectFinancials"),
    hub.load("agentRuns"),
    hub.load("approvals"),
    hub.load("deliverables"),
    hub.load("reviewRounds"),
    hub.load("checkIns"),
    hub.load("profiles"),
    hub.load("assignments"),
    hub.load("leave"),
    hub.load("clientFeedback"),
  ]);
  const today = isoInDays(0);
  const live = projects.filter((row) => !["wrapped", "lead"].includes(row.stage));

  return (
    <PageBody wide>
      <PageHeader title="Reports" description="Project health, pipeline, profitability, AI return on investment and creative ops KPIs.">
        <Tabs
          base="/reports"
          active={tab}
          tabs={[
            { id: "health", label: "Project health" },
            { id: "pipeline", label: "Pipeline" },
            { id: "profit", label: "Profitability" },
            { id: "ai", label: "AI return" },
            { id: "kpis", label: "Creative ops KPIs" },
          ]}
        />
      </PageHeader>

      {tab === "health" && (
        <div className="flex flex-col gap-4">
          <StatRow>
            {OPTIONS.health.map((option) => (
              <StatTile key={option.value} label={option.label} value={live.filter((row) => row.health === option.value).length} tone={option.tone === "good" ? "good" : option.tone === "bad" ? "bad" : "warn"} />
            ))}
            <StatTile label="Late tasks" value={tasks.filter((row) => row.status !== "done" && row.due && row.due < today).length} />
          </StatRow>
          <Panel title="Live projects">
            <List>
              {live
                .sort((a, b) => (a.health ?? "").localeCompare(b.health ?? "") * -1)
                .map((row) => {
                  const open = tasks.filter((task) => task.projectId === row.id && task.status !== "done");
                  const late = open.filter((task) => task.due && task.due < today).length;
                  const fin = financials.find((item) => item.projectId === row.id);
                  return (
                    <ListRow
                      key={row.id}
                      title={<Link href={`/projects/${row.id}`}>{row.name}</Link>}
                      meta={`${OPTIONS.projectStage.find((o) => o.value === row.stage)?.label} · ${open.length} open, ${late} late · next: ${row.nextMilestone}${fin ? ` · forecast ${Math.round((fin.forecastCost.amountCents / Math.max(1, fin.budget.amountCents)) * 100)}% of budget` : ""}`}
                      aside={<StatusPill set="health" value={row.health} />}
                    />
                  );
                })}
            </List>
          </Panel>
        </div>
      )}

      {tab === "pipeline" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Pipeline by stage" description="Value in euro, weighted by chance of winning.">
            <BarList
              rows={OPTIONS.leadStage
                .filter((option) => option.value !== "lost")
                .map((option) => {
                  const rows = leads.filter((row) => row.stage === option.value && row.value.currency === "EUR");
                  return { key: option.value, label: option.label, value: rows.reduce((sum, row) => sum + row.value.amountCents * (row.probability / 100), 0), detail: `${rows.length} lead${rows.length === 1 ? "" : "s"}` };
                })}
              format={(value) => formatMoneyWhole(value, "EUR")}
            />
          </Panel>
          <Panel title="Win rate">
            {(() => {
              const won = leads.filter((row) => row.stage === "won").length;
              const lost = leads.filter((row) => row.stage === "lost").length;
              return (
                <div className="flex flex-col gap-3 text-sm">
                  <Meter pct={won + lost ? (won / (won + lost)) * 100 : 0} warnAt={101} badAt={101} label="Won of decided" />
                  <span className="text-muted-foreground">
                    {won} won, {lost} lost this year.
                  </span>
                </div>
              );
            })()}
          </Panel>
          <Panel title="By source">
            <BarList
              rows={[...new Set(leads.map((row) => row.source))].map((source) => ({ key: source, label: source, value: leads.filter((row) => row.source === source).length }))}
            />
          </Panel>
        </div>
      )}

      {tab === "profit" && (
        <Panel title="Margin by project" description="Budget against cost to date (or forecast for live projects).">
          <BarList
            rows={financials
              .map((row) => {
                const project = projects.find((item) => item.id === row.projectId);
                const done = project && ["delivered", "wrapped"].includes(project.stage);
                const cost = done ? row.actualCost.amountCents : row.forecastCost.amountCents;
                const pct = row.budget.amountCents ? Math.round(((row.budget.amountCents - cost) / row.budget.amountCents) * 100) : 0;
                return { key: row.id, label: names.projects[row.projectId] ?? "", value: Math.max(0, pct), detail: `${formatMoneyWhole(row.budget.amountCents - cost, row.budget.currency)} ${done ? "actual" : "forecast"}` };
              })
              .sort((a, b) => b.value - a.value)}
            format={(value) => `${value}%`}
          />
        </Panel>
      )}

      {tab === "ai" && (
        <div className="flex flex-col gap-4">
          {(() => {
            const month = today.slice(0, 7);
            const monthRuns = runs.filter((row) => row.date.startsWith(month));
            const cost = monthRuns.reduce((sum, row) => sum + row.cost.amountCents, 0);
            const minutes = monthRuns.filter((row) => row.status !== "failed").reduce((sum, row) => sum + (MINUTES_SAVED[row.agent] ?? 5), 0);
            const decided = approvals.filter((row) => row.aiGenerated && row.status !== "pending");
            const approved = decided.filter((row) => row.status === "approved").length;
            return (
              <>
                <StatRow>
                  <StatTile label="Agent runs this month" value={monthRuns.length} />
                  <StatTile label="Model cost" value={formatMoney(cost, "EUR")} />
                  <StatTile label="Time saved (est.)" value={`${Math.round(minutes / 60)}h`} hint={`≈ ${formatMoneyWhole(Math.round((minutes / 60) * HOURLY_COST_CENTS), "EUR")} of team time`} tone="good" />
                  <StatTile label="Drafts approved" value={decided.length ? `${Math.round((approved / decided.length) * 100)}%` : "—"} hint={`${approved} of ${decided.length} decided`} />
                </StatRow>
                <Panel title="By agent" description="Runs this month and estimated hours saved, using a typical time for each job done by hand.">
                  <BarList
                    rows={AGENTS.map((agent) => {
                      const mine = monthRuns.filter((row) => row.agent === agent.id);
                      return { key: agent.id, label: agent.name, value: (mine.length * (MINUTES_SAVED[agent.id] ?? 5)) / 60, detail: `${mine.length} run${mine.length === 1 ? "" : "s"}, ${formatMoney(mine.reduce((s, r) => s + r.cost.amountCents, 0), "EUR")}` };
                    }).sort((a, b) => b.value - a.value)}
                    format={(value) => `${value.toFixed(1)}h`}
                  />
                </Panel>
              </>
            );
          })()}
        </div>
      )}

      {tab === "kpis" && (
        <div className="flex flex-col gap-4">
          {(() => {
            const delivered = deliverables.filter((row) => row.status === "delivered" || row.status === "approved");
            const onTime = delivered.filter((row) => row.updatedAt.slice(0, 10) <= row.due).length;
            const firstRound = rounds.filter((row) => row.round === 1 && row.status !== "awaiting_client" && row.status !== "internal_review");
            const firstApproved = firstRound.filter((row) => row.status === "approved").length;
            const perDeliverable = deliverables.length ? rounds.length / Math.max(1, new Set(rounds.map((row) => row.deliverableId)).size) : 0;
            const capacity = staffCapacityThisWeek(profiles, assignments, leave, new Date());
            const util = capacity.reduce((s, r) => s + r.bookedHours, 0) / Math.max(1, capacity.reduce((s, r) => s + r.capacityHours, 0));
            const doneCheckIns = checkIns.filter((row) => row.status === "done").length;
            const nps = feedback.length ? Math.round(((feedback.filter((row) => row.score >= 9).length - feedback.filter((row) => row.score <= 6).length) / feedback.length) * 100) : 0;
            return (
              <>
                <StatRow columns={5}>
                  <StatTile label="On-time delivery" value={delivered.length ? `${Math.round((onTime / delivered.length) * 100)}%` : "—"} hint={`${delivered.length} delivered or approved`} />
                  <StatTile label="First-round approval" value={firstRound.length ? `${Math.round((firstApproved / firstRound.length) * 100)}%` : "—"} />
                  <StatTile label="Rounds per deliverable" value={perDeliverable.toFixed(1)} />
                  <StatTile label="Team utilisation" value={`${Math.round(util * 100)}%`} hint="this week" tone={util > 1 ? "bad" : util > 0.85 ? "warn" : "good"} />
                  <StatTile label="Client NPS" value={nps} hint={`${feedback.length} responses`} />
                </StatRow>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Panel title="Monday and Friday check-ins" description="Do people confirm their task statuses?">
                    <Meter pct={checkIns.length ? (doneCheckIns / checkIns.length) * 100 : 0} warnAt={101} badAt={101} label="Completed" />
                    <p className="mt-2 text-sm text-muted-foreground">
                      {doneCheckIns} of {checkIns.length} completed.
                    </p>
                  </Panel>
                  <Panel title="Utilisation this week">
                    {capacity.length ? (
                      <BarList rows={capacity.map((row) => ({ key: row.userId, label: row.name, value: row.capacityHours ? Math.round((row.bookedHours / row.capacityHours) * 100) : 0, detail: `${row.bookedHours}h of ${Math.round(row.capacityHours)}h` }))} format={(value) => `${value}%`} />
                    ) : (
                      <Empty>No staff yet.</Empty>
                    )}
                  </Panel>
                </div>
              </>
            );
          })()}
        </div>
      )}
    </PageBody>
  );
}
