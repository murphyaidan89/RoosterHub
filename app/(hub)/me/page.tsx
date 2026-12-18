import type { Metadata } from "next";

import { StatRow, StatTile } from "@/components/dashboard/parts";
import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { isoInDays } from "@/lib/dates";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "My time & leave" };

/**
 * Personal → My time & leave (Aidan, 18/12/2026): your own leave, timesheets
 * and expense claims, for everyone on the team. Only your own rows: the
 * database shows Employees nothing else, and Leadership's view is filtered here.
 */
export default async function MyTimePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "leave" } = await searchParams;
  const names = await lookups(hub);
  const me = hub.user.id;
  const [leave, time, expenses] = await Promise.all([hub.load("leave"), hub.load("timeEntries"), hub.load("expenses")]);
  const myLeave = leave.filter((row) => row.userId === me);
  const myTime = time.filter((row) => row.userId === me);
  const myExpenses = expenses.filter((row) => row.userId === me);
  const year = isoInDays(0).slice(0, 4);
  const leaveDays = (rows: typeof myLeave) =>
    rows.reduce((sum, row) => sum + Math.max(1, Math.round((Date.parse(row.end) - Date.parse(row.start)) / 86_400_000) + 1), 0);
  const weekAgo = isoInDays(-7);
  const owed = myExpenses.filter((row) => row.status === "submitted" || row.status === "approved");

  return (
    <PageBody wide>
      <PageHeader title="My time & leave" description="Your leave, timesheets and expense claims in one place. Requests go to Leadership & Ops to approve.">
        <Tabs
          base="/me"
          active={tab}
          tabs={[
            { id: "leave", label: "Leave", count: myLeave.filter((row) => row.status === "requested").length },
            { id: "time", label: "Timesheets" },
            { id: "expenses", label: "Expenses", count: owed.length },
          ]}
        />
      </PageHeader>
      <div className="mb-4">
        <StatRow>
          <StatTile label={`Leave taken ${year}`} value={leaveDays(myLeave.filter((row) => row.status === "approved" && row.start.startsWith(year)))} hint="days approved" />
          <StatTile label="Leave waiting" value={myLeave.filter((row) => row.status === "requested").length} hint="requests to approve" />
          <StatTile label="Hours this week" value={myTime.filter((row) => row.date >= weekAgo).reduce((sum, row) => sum + row.hours, 0)} hint="last 7 days" />
          <StatTile label="Expenses to be paid" value={formatMoney(owed.reduce((sum, row) => sum + (row.amount.currency === "EUR" ? row.amount.amountCents : 0), 0), "EUR")} hint={`${owed.length} claim${owed.length === 1 ? "" : "s"}`} />
        </StatRow>
      </div>

      {tab === "leave" && (
        <TableBlock
          hub={hub}
          table="leave"
          tableKey="leave:mine"
          rows={plain(myLeave)}
          canEdit={false}
          fields={inForm(
            [f.sel("kind", "Kind", "leaveKind"), f.date("start", "From"), f.date("end", "To"), f.sel("status", "Status", "leaveStatus"), f.ref("approverId", "Approved by", names.people), f.text("note", "Note")],
            ["kind", "start", "end", "note"],
            ["kind", "start", "end"],
          )}
          titleField="kind"
          views={["grid", "gantt", "form"]}
          startField="start"
          endField="end"
          canCreate
          createLabel="Request leave"
          createDefaults={{ userId: me, status: "requested", kind: "annual" }}
        />
      )}
      {tab === "time" && (
        <TableBlock
          hub={hub}
          table="timeEntries"
          tableKey="timeEntries:mine"
          rows={plain(myTime)}
          fields={inForm(
            [f.date("date", "Date"), f.ref("projectId", "Project", names.projects, "/projects/{id}", { width: "16rem" }), f.num("hours", "Hours"), f.bool("billable", "Billable"), f.text("note", "Note")],
            ["projectId", "date", "hours", "billable", "note"],
            ["projectId", "date", "hours"],
          )}
          titleField="date"
          views={["grid", "calendar", "form"]}
          dateField="date"
          canCreate
          createLabel="Log time"
          createDefaults={{ userId: me, billable: true, date: isoInDays(0) }}
          presets={[{ name: "By project", config: { groupBy: "projectId" } }]}
        />
      )}
      {tab === "expenses" && (
        <TableBlock
          hub={hub}
          table="expenses"
          tableKey="expenses:mine"
          rows={plain(myExpenses)}
          canEdit={false}
          fields={inForm(
            [f.text("description", "Expense", { width: "16rem" }), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.text("category", "Category"), f.money("amount", "Amount"), f.date("date", "Date"), f.sel("status", "Status", "expenseStatus"), f.url("receiptUrl", "Receipt")],
            ["description", "projectId", "category", "amount", "date", "receiptUrl"],
            ["description", "amount", "date"],
          )}
          titleField="description"
          views={["grid", "form"]}
          canCreate
          createLabel="Claim an expense"
          createDefaults={{ userId: me, status: "submitted", category: "travel", date: isoInDays(0) }}
        />
      )}
    </PageBody>
  );
}
