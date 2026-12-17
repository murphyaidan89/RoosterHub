import type { Metadata } from "next";

import { Empty, Panel } from "@/components/dashboard/parts";
import { TonePill } from "@/components/data/pill";
import { PortalPage } from "@/components/portal/portal-page";
import { formatDate, isoInDays } from "@/lib/dates";
import { anyHub } from "@/lib/hub";
import { formatMoney } from "@/lib/money";
import { projectTitle } from "@/lib/projects/code";

export const metadata: Metadata = { title: "Invoices" };

export default async function Page() {
  const hub = await anyHub();
  const [invoices, projects] = await Promise.all([hub.load("invoices"), hub.load("projects")]);
  const today = isoInDays(0);
  const shown = invoices.filter((row) => row.status !== "draft").sort((a, b) => b.issued.localeCompare(a.issued));
  return (
    <PortalPage title="Invoices" description="Your invoices and where each one stands. Amounts shown before VAT.">
      <Panel title="All invoices">
        {shown.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 font-medium">Invoice</th>
                <th className="py-2 font-medium">Project</th>
                <th className="py-2 font-medium">Issued</th>
                <th className="py-2 font-medium">Due</th>
                <th className="py-2 text-right font-medium">Amount</th>
                <th className="py-2 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const overdue = row.status === "issued" && row.due < today;
                return (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="py-2.5 font-medium">{row.number}</td>
                    <td className="py-2.5">{(() => { const p = projects.find((candidate) => candidate.id === row.projectId); return p ? projectTitle(p) : ""; })()}</td>
                    <td className="py-2.5">{formatDate(row.issued)}</td>
                    <td className="py-2.5">{formatDate(row.due)}</td>
                    <td className="py-2.5 text-right tabular-nums">{formatMoney(row.amount.amountCents, row.amount.currency)}</td>
                    <td className="py-2.5 text-right">
                      <TonePill tone={row.status === "paid" ? "good" : overdue ? "bad" : "info"}>{row.status === "paid" ? `Paid ${row.paidOn ? formatDate(row.paidOn) : ""}` : overdue ? "Overdue" : "Due"}</TonePill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Empty>No invoices yet.</Empty>
        )}
      </Panel>
    </PortalPage>
  );
}
