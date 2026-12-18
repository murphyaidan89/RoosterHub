import type { Metadata } from "next";

import { chaseInvoice } from "@/app/actions/agents";
import { markInvoicePaid, raiseMilestoneInvoice } from "@/app/actions/finance";
import { BarList, Empty, Panel, StatRow, StatTile } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { TableBlock } from "@/components/data/table-block";
import { BudgetDownloads } from "@/components/budget/budget-sheet";
import { guardSection } from "@/components/page/no-access";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { getXeroAdapter } from "@/integrations/xero";
import { formatDate, formatDateTime, isoInDays } from "@/lib/dates";
import { invoiceFields } from "@/lib/field-sets";
import { f, inForm } from "@/lib/fields";
import { settleLegacyBudgetSheets } from "@/lib/budget/sync";
import { getStore } from "@/lib/db";
import { lookups, plain, staffHub } from "@/lib/hub";
import { formatMoneyWhole, type Money } from "@/lib/money";

export const metadata: Metadata = { title: "Finance" };

const sum = (rows: { amount: Money }[], currency = "EUR") => rows.filter((row) => row.amount.currency === currency).reduce((total, row) => total + row.amount.amountCents, 0);

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const blocked = guardSection(hub, "finance");
  if (blocked) return blocked;
  await settleLegacyBudgetSheets(getStore(), hub.actor).catch(() => 0);
  const { tab = "overview" } = await searchParams;
  const names = await lookups(hub);
  const [invoices, milestones, freelancerInvoices, financials, pos, expenses, buyouts, contracts, budgetLines] = await Promise.all([
    hub.load("invoices"),
    hub.load("billingMilestones"),
    hub.load("freelancerInvoices"),
    hub.load("projectFinancials"),
    hub.load("purchaseOrders"),
    hub.load("expenses"),
    hub.load("usageBuyouts"),
    hub.load("contracts"),
    hub.load("budgetLines"),
  ]);
  const today = isoInDays(0);
  const overdue = invoices.filter((row) => row.status === "issued" && row.due < today);
  const unpaid = invoices.filter((row) => row.status === "issued");
  const payables = freelancerInvoices.filter((row) => row.status === "submitted" || row.status === "approved");
  const month = today.slice(0, 7);
  const paidThisMonth = invoices.filter((row) => row.paidOn?.startsWith(month));
  const xero = await getXeroAdapter();
  const lastSync = await xero.lastSync();

  // Cash in over the next eight weeks: unpaid invoices by due date plus planned milestones.
  const weeks = Array.from({ length: 8 }, (_, i) => ({ start: isoInDays(i * 7), end: isoInDays(i * 7 + 6) }));
  const forecast = weeks.map((week, i) => {
    const fromInvoices = unpaid.filter((row) => (i === 0 ? row.due <= week.end : row.due >= week.start && row.due <= week.end));
    const fromMilestones = milestones.filter((row) => row.status === "planned" && row.due >= week.start && row.due <= week.end);
    return {
      key: week.start,
      label: `w/c ${formatDate(week.start).slice(0, 5)}`,
      value: sum(fromInvoices) + sum(fromMilestones),
      detail: `${fromInvoices.length} invoice${fromInvoices.length === 1 ? "" : "s"}, ${fromMilestones.length} planned`,
    };
  });

  return (
    <PageBody wide>
      <PageHeader title="Finance" description={`Money in and money out. Xero is the source of truth for invoices; ${lastSync ? `connected ${formatDateTime(lastSync)}` : "connect it in Settings → Integrations"}.`}>
        <Tabs
          base="/finance"
          active={tab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "invoices", label: "Invoices", count: overdue.length },
            { id: "billing", label: "Billing schedule" },
            { id: "payables", label: "Payables", count: payables.length },
            { id: "budgets", label: "Budget vs actual" },
            { id: "pos", label: "Purchase orders" },
            { id: "expenses", label: "Expenses", count: expenses.filter((row) => row.status === "submitted").length },
            { id: "buyouts", label: "Usage & renewals" },
            { id: "contracts", label: "Contracts" },
          ]}
        />
      </PageHeader>

      {tab === "overview" && (
        <div className="flex flex-col gap-4">
          <StatRow>
            <StatTile label="Unpaid" value={formatMoneyWhole(sum(unpaid), "EUR")} hint={`${unpaid.length} invoices${sum(unpaid, "GBP") ? ` + ${formatMoneyWhole(sum(unpaid, "GBP"), "GBP")}` : ""}`} />
            <StatTile label="Overdue" value={formatMoneyWhole(sum(overdue), "EUR")} hint={`${overdue.length} invoice${overdue.length === 1 ? "" : "s"}`} tone={overdue.length ? "bad" : "good"} />
            <StatTile label="Paid this month" value={formatMoneyWhole(sum(paidThisMonth), "EUR")} />
            <StatTile label="Owed to freelancers" value={formatMoneyWhole(sum(payables), "EUR")} hint={`${payables.length} invoices`} />
          </StatRow>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Cash coming in, next 8 weeks" description="Unpaid invoices by due date plus planned billing milestones (EUR). Overdue lands in the first week.">
              <BarList rows={forecast} format={(value) => formatMoneyWhole(value, "EUR")} />
            </Panel>
            <Panel title="Overdue" href="/finance?tab=invoices">
              {overdue.length ? (
                <ul className="flex flex-col divide-y">
                  {overdue.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                      <span>
                        <span className="font-medium">{row.number}</span> · {names.clients[row.clientId]}
                        <span className="block text-xs text-muted-foreground">
                          {formatMoneyWhole(row.amount.amountCents, row.amount.currency)} · due {formatDate(row.due)}
                          {row.lastReminderOn ? ` · reminded ${formatDate(row.lastReminderOn)}` : ""}
                        </span>
                      </span>
                      <div className="flex gap-2">
                        <ActionButton action={chaseInvoice.bind(null, row.id)} label="Draft reminder" ai />
                        <ActionButton action={markInvoicePaid.bind(null, row.id)} label="Mark paid" variant="ghost" />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nothing overdue.</Empty>
              )}
            </Panel>
            <Panel title="Milestones due to invoice" href="/finance?tab=billing">
              <ul className="flex flex-col divide-y">
                {milestones
                  .filter((row) => row.status === "planned" && row.due <= isoInDays(14))
                  .map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>
                        <span className="font-medium">{names.projects[row.projectId]}</span>
                        <span className="block text-xs text-muted-foreground">
                          {row.label} · {formatMoneyWhole(row.amount.amountCents, row.amount.currency)} · {formatDate(row.due)}
                        </span>
                      </span>
                      <ActionButton action={raiseMilestoneInvoice.bind(null, row.id)} label="Raise invoice" />
                    </li>
                  ))}
              </ul>
              {milestones.filter((row) => row.status === "planned" && row.due <= isoInDays(14)).length === 0 && <Empty>Nothing due in the next two weeks.</Empty>}
            </Panel>
            <Panel title="Renewals coming up" href="/finance?tab=buyouts">
              <ul className="flex flex-col gap-2 text-sm">
                {buyouts
                  .filter((row) => row.status === "expiring" || (row.expires <= isoInDays(60) && row.status === "active"))
                  .map((row) => (
                    <li key={row.id} className="flex justify-between gap-2">
                      <span>
                        {row.asset} <span className="text-muted-foreground">· {names.clients[row.clientId]}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">expires {formatDate(row.expires)}</span>
                    </li>
                  ))}
              </ul>
            </Panel>
          </div>
        </div>
      )}

      {tab === "invoices" && (
        <TableBlock
          hub={hub}
          table="invoices"
          tableKey="invoices"
          rows={plain(invoices.map((row) => ({ ...row, overdue: row.status === "issued" && row.due < today })))}
          fields={[...invoiceFields(names), f.bool("overdue", "Overdue", { editable: false })]}
          titleField="number"
          views={["grid", "kanban", "calendar", "form"]}
          kanbanField="status"
          dateField="due"
          canCreate
          createLabel="New invoice"
          createDefaults={{ status: "draft", kind: "milestone", vatRatePct: 23, issued: today, amount: { amountCents: 0, currency: "EUR" } }}
          presets={[
            { name: "Unpaid", config: { filters: { status: "issued" } } },
            { name: "By client", config: { groupBy: "clientId" } },
          ]}
        />
      )}

      {tab === "billing" && (
        <TableBlock
          hub={hub}
          table="billingMilestones"
          tableKey="billingMilestones"
          rows={plain(milestones)}
          fields={inForm(
            [
              f.text("label", "Milestone", { width: "16rem" }),
              f.ref("projectId", "Project", names.projects, "/projects/{id}"),
              f.sel("kind", "Kind", "invoiceKind"),
              f.num("pct", "%"),
              f.money("amount", "Amount"),
              f.date("due", "Due"),
              f.sel("status", "Status", "billingStatus"),
              f.ref("invoiceId", "Invoice", Object.fromEntries(invoices.map((row) => [row.id, row.number])), undefined, { editable: false }),
            ],
            ["label", "projectId", "kind", "pct", "amount", "due"],
            ["label", "projectId", "amount", "due"],
          )}
          titleField="label"
          views={["grid", "calendar", "form"]}
          dateField="due"
          canCreate
          createLabel="Add milestone"
          createDefaults={{ status: "planned", kind: "milestone", pct: 50 }}
          presets={[{ name: "By project", config: { groupBy: "projectId" } }]}
        />
      )}

      {tab === "payables" && (
        <TableBlock
          hub={hub}
          table="freelancerInvoices"
          tableKey="freelancerInvoices"
          rows={plain(freelancerInvoices)}
          fields={[
            f.text("reference", "Reference", { width: "9rem" }),
            f.ref("crewId", "Freelancer", names.crew, "/crew/{id}"),
            f.ref("projectId", "Project", names.projects, "/projects/{id}"),
            f.text("description", "For"),
            f.money("amount", "Amount"),
            f.date("submitted", "Submitted"),
            f.sel("status", "Status", "freelancerInvoiceStatus"),
            f.ref("approvedBy", "Approved by", names.people),
            f.date("paidOn", "Paid"),
          ]}
          titleField="reference"
          views={["grid", "kanban"]}
          kanbanField="status"
        />
      )}

      {tab === "budgets" && (
        <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          A project with budget lines takes its budget, spend and forecast from its Budget tab, so change those figures there. Projects without lines can be edited here.
        </p>
        <TableBlock
          hub={hub}
          table="projectFinancials"
          tableKey="projectFinancials"
          rows={plain(
            financials.map((row) => ({
              ...row,
              variancePct: row.budget.amountCents ? Math.round(((row.forecastCost.amountCents - row.budget.amountCents) / row.budget.amountCents) * 100) : 0,
              marginPct: row.budget.amountCents ? Math.round(((row.budget.amountCents - row.forecastCost.amountCents) / row.budget.amountCents) * 100) : 0,
              lines: budgetLines.filter((line) => line.projectId === row.projectId).length,
            })),
          )}
          fields={[
            f.ref("projectId", "Project", names.projects, "/projects/{id}?tab=budget", { width: "20rem", editable: false }),
            f.money("budget", "Budget"),
            f.money("actualCost", "Spent"),
            f.money("forecastCost", "Forecast"),
            f.num("variancePct", "Forecast vs budget %", { editable: false }),
            f.num("marginPct", "Margin at forecast %", { editable: false }),
            f.num("lines", "Budget lines", { editable: false }),
          ]}
          titleField="projectId"
          views={["grid"]}
          presets={[{ name: "Most over budget", config: { sort: { key: "variancePct", dir: "desc" } } }]}
        />
        {(() => {
          const withLines = financials.filter((row) => budgetLines.some((line) => line.projectId === row.projectId));
          return (
            <Panel title="Download a budget" description="The line-by-line budget as a PDF in the Maverick call sheet style, or as a spreadsheet (CSV).">
              {withLines.length ? (
                <ul className="flex flex-col divide-y" data-testid="budget-download-list">
                  {withLines.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <a href={`/projects/${row.projectId}?tab=budget`} className="font-medium hover:underline">
                        {names.projects[row.projectId] ?? "Project"}
                      </a>
                      <span className="flex items-center gap-3">
                        <span className="tabular-nums text-muted-foreground">{formatMoneyWhole(row.budget.amountCents, row.budget.currency)}</span>
                        <BudgetDownloads projectId={row.projectId} size="xs" />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No project has budget lines yet. Start one from a project&apos;s Budget tab.</Empty>
              )}
            </Panel>
          );
        })()}
        </div>
      )}

      {tab === "pos" && (
        <TableBlock
          hub={hub}
          table="purchaseOrders"
          tableKey="purchaseOrders"
          rows={plain(pos)}
          fields={inForm(
            [f.text("number", "PO", { width: "7rem" }), f.text("supplier", "Supplier"), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.sel("category", "Category", "rateCategory"), f.money("amount", "Amount"), f.sel("status", "Status", "poStatus")],
            ["number", "supplier", "projectId", "category", "amount"],
            ["number", "supplier", "projectId", "amount"],
          )}
          titleField="number"
          views={["grid", "kanban", "form"]}
          kanbanField="status"
          canCreate
          createLabel="New PO"
          createDefaults={{ status: "draft", category: "kit", number: `PO-${2100 + pos.length + 1}` }}
        />
      )}

      {tab === "expenses" && (
        <TableBlock
          hub={hub}
          table="expenses"
          tableKey="expenses"
          rows={plain(expenses)}
          fields={inForm(
            [f.text("description", "Expense", { width: "16rem" }), f.ref("userId", "Who", names.allPeople), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.text("category", "Category"), f.money("amount", "Amount"), f.date("date", "Date"), f.sel("status", "Status", "expenseStatus"), f.url("receiptUrl", "Receipt")],
            ["description", "projectId", "category", "amount", "date", "receiptUrl"],
            ["description", "amount", "date"],
          )}
          titleField="description"
          views={["grid", "kanban", "form"]}
          kanbanField="status"
          canCreate
          createLabel="Add expense"
          createDefaults={{ userId: hub.user.id, status: "submitted", category: "travel", date: today }}
        />
      )}

      {tab === "buyouts" && (
        <TableBlock
          hub={hub}
          table="usageBuyouts"
          tableKey="usageBuyouts"
          rows={plain(buyouts)}
          fields={inForm(
            [f.text("asset", "Asset", { width: "16rem" }), f.ref("clientId", "Client", names.clients), f.text("media", "Media"), f.text("territory", "Territory"), f.date("start", "From"), f.date("expires", "Expires"), f.money("renewalFee", "Renewal fee"), f.sel("status", "Status", "buyoutStatus")],
            ["asset", "clientId", "media", "territory", "start", "expires", "renewalFee"],
            ["asset", "clientId", "expires"],
          )}
          titleField="asset"
          views={["grid", "calendar", "form"]}
          dateField="expires"
          canCreate
          createLabel="Add buyout"
          createDefaults={{ status: "active", media: "both", territory: "Ireland & UK" }}
        />
      )}

      {tab === "contracts" && (
        <TableBlock
          hub={hub}
          table="contracts"
          tableKey="contracts"
          rows={plain(contracts)}
          fields={inForm(
            [f.text("party", "Party", { width: "16rem" }), f.text("partyKind", "Party is"), f.sel("kind", "Kind", "contractKind"), f.date("signed", "Signed"), f.date("renewal", "Renewal"), f.url("fileUrl", "Signed copy")],
            ["party", "partyKind", "kind", "signed", "renewal", "fileUrl"],
            ["party", "kind"],
          )}
          titleField="party"
          views={["grid", "form"]}
          canCreate
          createLabel="Add contract"
          createDefaults={{ partyKind: "client", kind: "msa" }}
        />
      )}
    </PageBody>
  );
}
