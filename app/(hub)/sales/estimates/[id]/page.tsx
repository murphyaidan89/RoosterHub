import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { queueEstimate, recalcEstimate } from "@/app/actions/sales";
import { Panel, StatRow, StatTile } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { StatusPill, TonePill } from "@/components/data/pill";
import { TableBlock } from "@/components/data/table-block";
import { guardSection } from "@/components/page/no-access";
import { EditableTitle } from "@/components/page/editable-title";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { formatDate } from "@/lib/dates";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Estimate" };

export default async function EstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const hub = await staffHub();
  const blocked = guardSection(hub, "sales");
  if (blocked) return blocked;
  const { id } = await params;
  const estimates = await hub.load("estimates");
  const estimate = estimates.find((row) => row.id === id);
  if (!estimate) notFound();
  const names = await lookups(hub);
  const [lines, rateCard, assignments, profiles, bookings, shootDays, leave] = await Promise.all([
    hub.load("estimateLines"),
    hub.load("rateCard"),
    hub.load("assignments"),
    hub.load("profiles"),
    hub.load("crewBookings"),
    hub.load("shootDays"),
    hub.load("leave"),
  ]);
  const mine = lines.filter((row) => row.estimateId === id);
  const cost = mine.reduce((sum, row) => sum + row.unitCost.amountCents * row.quantity, 0);
  const sell = mine.reduce((sum, row) => sum + Math.round(row.unitSell.amountCents * (1 + estimate.markupPct / 100)) * row.quantity, 0);
  const margin = sell ? Math.round(((sell - cost) / sell) * 100) : 0;

  // Capacity check: on each shoot date, how many producers and editors are free, and how many crew are already out.
  const staff = profiles.filter((row) => (row.role === "leadership" || row.role === "employee") && row.active);
  const capacity = estimate.shootDates.map((date) => {
    const busy = staff.filter((person) => leave.some((row) => row.userId === person.id && row.status === "approved" && row.start <= date && row.end >= date) || assignments.filter((row) => row.personId === person.id && row.start <= date && row.end >= date).reduce((sum, row) => sum + row.hoursPerDay, 0) >= 7);
    const crewOut = new Set(bookings.filter((row) => row.status === "confirmed" && shootDays.find((day) => day.id === row.shootDayId)?.date === date).map((row) => row.crewId)).size;
    const free = staff.length - busy.length;
    return { date, free, crewOut, level: free >= 3 ? "green" : free >= 2 ? "amber" : "red" };
  });

  return (
    <PageBody wide>
      <PageHeader
        crumbs={[{ label: "Clients & sales", href: "/sales?tab=estimates" }]}
        eyebrow={`${estimate.number} · v${estimate.version} · ${names.clients[estimate.clientId]}`}
        title={<EditableTitle table="estimates" id={estimate.id} field="title" value={estimate.title} canEdit={hub.isStaff} label="estimate title" />}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill set="estimateStatus" value={estimate.status} />
            {estimate.validUntil && <span>Valid until {formatDate(estimate.validUntil)}</span>}
            {estimate.projectId && (
              <Link className="underline" href={`/projects/${estimate.projectId}`}>
                {names.projects[estimate.projectId]}
              </Link>
            )}
          </span>
        }
        actions={
          <>
            <ActionButton action={recalcEstimate.bind(null, id)} label="Update totals" />
            {estimate.status === "draft" && <ActionButton action={queueEstimate.bind(null, id)} label="Send to client" variant="default" />}
          </>
        }
      />
      <StatRow>
        <StatTile label="Client price (ex VAT)" value={formatMoney(sell, estimate.currency)} hint={`${formatMoney(Math.round(sell * (1 + estimate.vatRatePct / 100)), estimate.currency)} with ${estimate.vatRatePct}% VAT`} />
        <StatTile label="Our cost" value={formatMoney(cost, estimate.currency)} />
        <StatTile label="Margin" value={`${margin}%`} tone={margin < 30 ? "bad" : margin < 40 ? "warn" : "good"} hint={margin < 30 ? "Below the 30% floor" : "Above the 30% floor"} />
        <StatTile label="Markup on lines" value={`${estimate.markupPct}%`} hint="Edit on the estimate record" />
      </StatRow>
      <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
        <TableBlock
          hub={hub}
          table="estimateLines"
          tableKey={`estimateLines:${id}`}
          rows={plain(mine)}
          fields={inForm(
            [
              f.text("description", "Line", { width: "18rem" }),
              f.sel("category", "Category", "rateCategory"),
              f.num("quantity", "Qty"),
              f.text("unit", "Unit"),
              f.money("unitCost", "Cost each"),
              f.money("unitSell", "Price each"),
              f.ref("rateCardId", "From rate card", Object.fromEntries(rateCard.map((row) => [row.id, row.item])), undefined, { hidden: true }),
              f.num("actualQuantity", "Actual (at wrap)", { hidden: true }),
            ],
            ["description", "category", "quantity", "unit", "unitCost", "unitSell"],
            ["description", "quantity", "unit"],
          )}
          titleField="description"
          views={["grid", "form"]}
          canCreate
          createLabel="Add line"
          createDefaults={{ estimateId: id, category: "crew", quantity: 1, unit: "day", unitCost: { amountCents: 0, currency: estimate.currency }, unitSell: { amountCents: 0, currency: estimate.currency } }}
          presets={[{ name: "By category", config: { groupBy: "category" } }]}
        />
        <div className="flex flex-col gap-4">
          <Panel title="Capacity check" description="Before you promise dates: who's free on each shoot day.">
            {capacity.length ? (
              <ul className="flex flex-col gap-2 text-sm">
                {capacity.map((row) => (
                  <li key={row.date} className="flex items-center justify-between gap-2">
                    <span>{formatDate(row.date)}</span>
                    <span className="text-xs text-muted-foreground">
                      {row.free} team free · {row.crewOut} crew already out
                    </span>
                    <TonePill tone={row.level === "green" ? "good" : row.level === "amber" ? "warn" : "bad"}>{row.level === "green" ? "Clear" : row.level === "amber" ? "Tight" : "Clash"}</TonePill>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Add shoot dates to the estimate to check capacity.</p>
            )}
          </Panel>
          <Panel title="What the client sees">
            <ul className="flex flex-col gap-1 text-sm">
              {estimate.summaryLines.map((line, index) => (
                <li key={index} className="flex justify-between gap-2">
                  <span>
                    {line.description} <span className="text-muted-foreground">× {line.quantity}</span>
                  </span>
                  <span className="tabular-nums">{formatMoney(line.total.amountCents, line.total.currency)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Costs and margin never reach the client. Press &quot;Update totals&quot; after editing lines.</p>
          </Panel>
        </div>
      </div>
    </PageBody>
  );
}
