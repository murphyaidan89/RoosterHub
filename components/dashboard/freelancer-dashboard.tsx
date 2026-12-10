import { formatDate, formatDayDate } from "@/lib/dates";
import type { FreelancerDashboard as Data } from "@/lib/dashboards/freelancer";
import { DashboardGrid, Empty, List, ListRow, Panel, Pill, StatRow, StatTile, WeatherPill, money, moneyList, type PillTone } from "./parts";

const INVOICE_STATUS: Record<Data["invoices"][number]["status"], { label: string; tone: PillTone }> = {
  submitted: { label: "Submitted", tone: "neutral" },
  approved: { label: "Approved, payment due", tone: "neutral" },
  paid: { label: "Paid", tone: "good" },
  queried: { label: "Query raised", tone: "warn" },
};

/** Crew portal home: my bookings, call sheets and my invoices. No rates or budgets. */
export function FreelancerDashboard({ data }: { data: Data }) {
  const { kpis, bookings, invoices } = data;
  return (
    <div data-testid="freelancer-dashboard">
      <StatRow>
        <StatTile testId="kpi-upcoming" label="Upcoming shoot days" value={kpis.upcoming} hint={`${kpis.confirmed} confirmed`} />
        <StatTile
          testId="kpi-holds"
          label="Holds to answer"
          value={kpis.pencilled}
          hint={kpis.pencilled ? "Pencilled, not yet confirmed" : "Nothing pencilled"}
          tone={kpis.pencilled ? "warn" : "good"}
        />
        <StatTile testId="kpi-awaiting" label="Awaiting payment" value={moneyList(kpis.awaitingPayment)} hint="Your invoices not yet paid" />
        <StatTile testId="kpi-paid" label="Paid · 12 months" value={money(kpis.paid12m)} />
      </StatRow>

      <DashboardGrid>
        <Panel className="lg:col-span-4" title="Your bookings" description="Soonest first" testId="panel-bookings">
          {bookings.length ? (
            <List>
              {bookings.map((booking) => (
                <ListRow
                  key={booking.id}
                  testId="booking"
                  title={`${formatDayDate(booking.date)} · ${booking.projectName}`}
                  meta={
                    <span className="flex flex-col gap-1">
                      <span>
                        {booking.role} · call {booking.callTime} · {booking.location}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <WeatherPill risk={booking.weatherRisk} />
                        {booking.backupDate && <span>Backup {formatDayDate(booking.backupDate)}</span>}
                      </span>
                    </span>
                  }
                  aside={
                    <>
                      {booking.status === "confirmed" ? (
                        <Pill tone="good">Confirmed</Pill>
                      ) : (
                        <Pill tone="warn">Pencil{booking.holdExpires ? ` until ${formatDate(booking.holdExpires)}` : ""}</Pill>
                      )}
                      {booking.callSheetReady ? (
                        <Pill tone="neutral">Call sheet ready</Pill>
                      ) : (
                        <span className="text-xs text-muted-foreground">Call sheet to follow</span>
                      )}
                    </>
                  }
                />
              ))}
            </List>
          ) : (
            <Empty>No bookings coming up.</Empty>
          )}
        </Panel>

        <Panel className="lg:col-span-2" title="Your invoices" href="/portal/crew/invoices" hrefLabel="All invoices" testId="panel-invoices">
          {invoices.length ? (
            <List>
              {invoices.map((invoice) => (
                <ListRow
                  key={invoice.id}
                  testId="crew-invoice"
                  title={invoice.reference}
                  meta={`${invoice.projectName} · sent ${formatDate(invoice.submitted)}`}
                  aside={
                    <>
                      <span className="font-medium tabular-nums">{money(invoice.amount)}</span>
                      <Pill tone={INVOICE_STATUS[invoice.status].tone}>
                        {invoice.status === "paid" && invoice.paidOn
                          ? `Paid ${formatDate(invoice.paidOn)}`
                          : INVOICE_STATUS[invoice.status].label}
                      </Pill>
                    </>
                  }
                />
              ))}
            </List>
          ) : (
            <Empty>No invoices yet.</Empty>
          )}
        </Panel>
      </DashboardGrid>
    </div>
  );
}
