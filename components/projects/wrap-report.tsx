import { fileWrapReport } from "@/app/actions/projects";
import { BarList, List, ListRow, Panel, StatRow, StatTile } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { sheetTotals } from "@/lib/budget/sheet";
import { formatDate } from "@/lib/dates";
import { OPTIONS } from "@/lib/labels";
import type { Hub } from "@/lib/hub";
import { formatMoneyWhole } from "@/lib/money";
import type { Project } from "@/lib/db/types";

const SECTION_LABEL = Object.fromEntries(OPTIONS.budgetSection.map((o) => [o.value, o.label])) as Record<string, string>;

/** Project → Wrap: how the job went against plan, for pricing and the next pitch. Money parts are Leadership only. */
export async function WrapReport({ hub, project, clientName }: { hub: Hub; project: Project; clientName: string }) {
  const id = project.id;
  const mine = <T extends { projectId: string | null }>(rows: T[]) => rows.filter((row) => row.projectId === id);
  const [shootDays, deliverables, rounds, incidents, people, docs] = await Promise.all([
    hub.load("shootDays"),
    hub.load("deliverables"),
    hub.load("reviewRounds"),
    hub.load("incidents"),
    hub.load("profiles"),
    hub.load("knowledgeDocs"),
  ]);
  const days = mine(shootDays);
  const dayIds = new Set(days.map((row) => row.id));
  const dels = mine(deliverables);
  const usedRounds = Math.max(0, ...mine(rounds).map((row) => row.round));
  const filed = docs.find((doc) => doc.kind === "retro" && doc.title.includes(project.code ?? project.name));
  const name = (userId: string) => people.find((row) => row.id === userId)?.fullName ?? "Someone";

  const money = hub.isLeadership
    ? await Promise.all([hub.load("budgetLines"), hub.load("projectFinancials"), hub.load("timeEntries"), hub.load("clientFeedback")]).catch(() => null)
    : null;
  const lines = money ? mine(money[0]) : [];
  const fin = money?.[1].find((row) => row.projectId === id);
  const totals = lines.length ? sheetTotals(lines, fin?.feePct ?? null, fin?.insurancePct ?? null, fin?.budget.currency ?? "EUR") : null;
  const time = money ? mine(money[2]) : [];
  const hoursBy = new Map<string, number>();
  for (const row of time) hoursBy.set(row.userId, (hoursBy.get(row.userId) ?? 0) + row.hours);
  const feedback = money ? money[3].filter((row) => row.projectId === id) : [];
  const currency = totals?.currency ?? "EUR";

  return (
    <div className="flex flex-col gap-4" data-testid="wrap-report">
      <StatRow>
        <StatTile label="Shoot days" value={days.length} hint={days.some((row) => row.status === "moved") ? `${days.filter((row) => row.status === "moved").length} moved` : "None moved"} />
        <StatTile label="Delivered" value={`${dels.filter((row) => row.status === "delivered").length}/${dels.length}`} hint="deliverables" />
        <StatTile label="Review rounds" value={`${usedRounds}/${project.reviewRounds}`} hint={usedRounds > project.reviewRounds ? "More than the package" : "Within the package"} tone={usedRounds > project.reviewRounds ? "bad" : "good"} />
        {totals ? (
          <StatTile label="Margin at wrap" value={`${totals.marginPct}%`} hint={`${formatMoneyWhole(totals.margin, currency)} on ${formatMoneyWhole(totals.total, currency)}`} tone={totals.margin < 0 ? "bad" : "good"} />
        ) : (
          <StatTile label="Incidents" value={incidents.filter((row) => dayIds.has(row.shootDayId)).length} hint="logged on shoot days" />
        )}
      </StatRow>
      <div className="grid gap-4 lg:grid-cols-2">
        {totals && (
          <Panel title="Budget against actual" description="By section, from the Budget tab. Leadership only.">
            <List>
              {totals.bySection
                .filter((row) => row.lines)
                .map((row) => (
                  <ListRow
                    key={row.section}
                    title={SECTION_LABEL[row.section] ?? row.section}
                    meta={`Estimate ${formatMoneyWhole(row.estimate, currency)} · actual ${formatMoneyWhole(row.actual, currency)}`}
                    aside={<span className={row.actual > row.estimate ? "text-destructive" : "text-muted-foreground"}>{row.actual > row.estimate ? "over" : "within"}</span>}
                  />
                ))}
            </List>
          </Panel>
        )}
        {money && (
          <Panel title="Hours logged" description={`${time.reduce((sum, row) => sum + row.hours, 0)} hours from timesheets`}>
            <BarList rows={[...hoursBy].map(([userId, hours]) => ({ key: userId, label: name(userId), value: hours }))} format={(value) => `${value} h`} emptyLabel="No time logged against this project." />
          </Panel>
        )}
        {money && (
          <Panel title="Client feedback">
            {feedback.length ? (
              <List>
                {feedback.map((row) => (
                  <ListRow key={row.id} title={row.comment} meta={`${row.score}/10 · ${formatDate(row.date)}`} />
                ))}
              </List>
            ) : (
              <p className="text-sm text-muted-foreground">No feedback recorded yet. Add it under Clients & sales → Feedback.</p>
            )}
          </Panel>
        )}
        <Panel title="File the wrap report" description="Saves a summary in Knowledge & templates as a retro, without any money, so the team can learn from it.">
          <div className="flex flex-col gap-3 text-sm">
            {filed ? <p>Filed as &ldquo;{filed.title}&rdquo; in Knowledge & templates.</p> : <p className="text-muted-foreground">Not filed yet.</p>}
            <ActionButton
              action={fileWrapReport.bind(null, id, clientName)}
              label={filed ? "File it again with the latest figures" : "File the wrap report"}
              variant={filed ? "outline" : "default"}
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}
