import type { Metadata } from "next";

import { Empty, Panel } from "@/components/dashboard/parts";
import { StatusPill } from "@/components/data/pill";
import { InvoiceForm } from "@/components/portal/crew-forms";
import { PortalPage } from "@/components/portal/portal-page";
import { formatDate, isoInDays } from "@/lib/dates";
import { anyHub } from "@/lib/hub";
import { formatMoney } from "@/lib/money";
import { crewContext } from "@/lib/portal";

export const metadata: Metadata = { title: "Invoices" };

export default async function Page() {
  const hub = await anyHub();
  const { mine, dayOf, projectOf } = await crewContext(hub);
  const invoices = (await hub.load("freelancerInvoices")).sort((a, b) => b.submitted.localeCompare(a.submitted));
  const today = isoInDays(0);
  const jobs = mine
    .filter((row) => row.status === "confirmed" && (dayOf.get(row.shootDayId)?.date ?? "") <= today && !invoices.some((inv) => inv.bookingId === row.id))
    .map((row) => ({ id: row.id, label: `${projectOf.get(row.projectId)?.name ?? ""} · ${row.role} · ${formatDate(dayOf.get(row.shootDayId)?.date ?? today)}` }));
  return (
    <PortalPage title="Invoices" description="Invoice against a job once it's done. We pay within 30 days of approval.">
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        {jobs.length ? <InvoiceForm jobs={jobs} /> : <Panel title="Submit an invoice"><Empty>Nothing to invoice yet. Jobs appear here after the shoot day.</Empty></Panel>}
        <Panel title="Your invoices">
          {invoices.length ? (
            <ul className="flex flex-col divide-y">
              {invoices.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span>
                    <span className="font-medium">{row.reference}</span> · {projectOf.get(row.projectId)?.name}
                    <span className="block text-xs text-muted-foreground">
                      Submitted {formatDate(row.submitted)}
                      {row.paidOn ? ` · paid ${formatDate(row.paidOn)}` : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums">{formatMoney(row.amount.amountCents, row.amount.currency)}</span>
                    <StatusPill set="freelancerInvoiceStatus" value={row.status} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No invoices yet.</Empty>
          )}
        </Panel>
      </div>
    </PortalPage>
  );
}
