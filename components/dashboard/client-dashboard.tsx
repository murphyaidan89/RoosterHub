import { Check } from "lucide-react";

import { formatDate, formatDayDate } from "@/lib/dates";
import { CLIENT_STEPS, type ClientDashboard as Data } from "@/lib/dashboards/client";
import { cn } from "@/lib/utils";
import { DashboardGrid, Empty, List, ListRow, Panel, Pill, StatRow, StatTile, money, type PillTone } from "./parts";

const INVOICE_STATE: Record<Data["invoices"][number]["state"], { label: string; tone: PillTone }> = {
  paid: { label: "Paid", tone: "good" },
  due: { label: "Due", tone: "neutral" },
  overdue: { label: "Overdue", tone: "bad" },
};

function Steps({ index, complete }: { index: number; complete: boolean }) {
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label={`Stage ${index + 1} of ${CLIENT_STEPS.length}: ${CLIENT_STEPS[index]}`}>
      {CLIENT_STEPS.map((step, i) => {
        const done = complete || i < index;
        const current = !complete && i === index;
        return (
          <li key={step} className="flex flex-col gap-1.5">
            <span className={cn("h-1 rounded-full", done || current ? "bg-brand" : "bg-muted", current && "opacity-60")} />
            <span className={cn("flex items-center gap-1 text-xs", current ? "font-medium text-foreground" : "text-muted-foreground")}>
              {done && <Check className="size-3" aria-hidden />}
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Client portal home: their projects, reviews waiting and invoices. Never costs. */
export function ClientDashboard({ data }: { data: Data }) {
  const { kpis, projects, reviews, invoices, shoots } = data;
  return (
    <div data-testid="client-dashboard">
      <StatRow>
        <StatTile testId="kpi-active-projects" label="Projects in progress" value={kpis.activeProjects} />
        <StatTile
          testId="kpi-reviews"
          label="Waiting for your review"
          value={kpis.awaitingReview}
          hint={kpis.awaitingReview ? "Your comments keep the edit moving" : "Nothing waiting"}
          tone={kpis.awaitingReview ? "warn" : "good"}
        />
        <StatTile testId="kpi-paid" label="Invoices paid" value={money(kpis.paid)} hint={`${money(kpis.outstanding)} still to pay`} />
        <StatTile
          testId="kpi-overdue"
          label="Overdue"
          value={money(kpis.overdue)}
          hint={kpis.overdueCount ? `${kpis.overdueCount} ${kpis.overdueCount === 1 ? "invoice" : "invoices"} past due` : "All up to date, thank you"}
          tone={kpis.overdueCount ? "bad" : "good"}
        />
      </StatRow>

      <DashboardGrid>
        <Panel className="lg:col-span-4" title="Your projects" description="Where each one is and what happens next" testId="panel-projects">
          {projects.length ? (
            <ul className="flex flex-col divide-y">
              {projects.map((project) => (
                <li key={project.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0" data-testid="client-project">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium">{project.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {project.complete ? `Completed ${formatDate(project.endDate)}` : `Next: ${project.nextMilestone}`}
                      </span>
                    </div>
                    <Pill tone={project.complete ? "good" : "neutral"}>{project.complete ? "Complete" : project.step}</Pill>
                  </div>
                  <Steps index={project.stepIndex} complete={project.complete} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No projects yet.</Empty>
          )}
        </Panel>

        <Panel className="lg:col-span-2" title="Waiting for your review" href="/portal/client/reviews" hrefLabel="Reviews" testId="panel-reviews">
          {reviews.length ? (
            <List>
              {reviews.map((review) => (
                <ListRow
                  key={review.id}
                  testId="client-review"
                  title={review.title}
                  meta={`${review.projectName} · round ${review.round}${review.sentOn ? ` · sent ${formatDate(review.sentOn)}` : ""}`}
                  aside={<span className="text-xs text-muted-foreground">Due {formatDate(review.due)}</span>}
                />
              ))}
            </List>
          ) : (
            <Empty>Nothing to review right now.</Empty>
          )}
        </Panel>

        <Panel className="lg:col-span-4" title="Invoices" href="/portal/client/invoices" hrefLabel="All invoices" testId="panel-invoices">
          {invoices.length ? (
            <div className="-mx-5 overflow-x-auto px-5">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-3 font-medium">Invoice</th>
                    <th className="pb-3 font-medium">Issued</th>
                    <th className="pb-3 font-medium">Due</th>
                    <th className="pb-3 text-right font-medium">Amount</th>
                    <th className="pb-3 pl-4 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} data-testid="client-invoice">
                      <td className="py-3 pr-4">
                        <div className="flex flex-col">
                          <span className="font-medium">{invoice.number}</span>
                          <span className="text-xs text-muted-foreground">{invoice.projectName}</span>
                        </div>
                      </td>
                      <td className="py-3 tabular-nums">{formatDate(invoice.issued)}</td>
                      <td className="py-3 tabular-nums">{formatDate(invoice.due)}</td>
                      <td className="py-3 text-right font-medium tabular-nums">{money(invoice.amount)}</td>
                      <td className="py-3 pl-4 text-right">
                        <Pill tone={INVOICE_STATE[invoice.state].tone}>
                          {invoice.state === "overdue"
                            ? `Overdue · ${invoice.daysOverdue} days`
                            : invoice.state === "paid" && invoice.paidOn
                              ? `Paid ${formatDate(invoice.paidOn)}`
                              : INVOICE_STATE[invoice.state].label}
                        </Pill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No invoices yet.</Empty>
          )}
        </Panel>

        <Panel className="lg:col-span-2" title="Coming up" description="Shoot dates on your projects" testId="panel-shoots">
          {shoots.length ? (
            <List>
              {shoots.map((shoot) => (
                <ListRow
                  key={shoot.id}
                  title={formatDayDate(shoot.date)}
                  meta={
                    <>
                      {shoot.location}
                      {shoot.backupDate && <> · backup {formatDate(shoot.backupDate)}</>}
                    </>
                  }
                />
              ))}
            </List>
          ) : (
            <Empty>No shoots booked.</Empty>
          )}
        </Panel>
      </DashboardGrid>
    </div>
  );
}
