import type { Metadata } from "next";

import { approveEstimate } from "@/app/actions/sales";
import { Empty, List, ListRow, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { StatusPill } from "@/components/data/pill";
import { PortalPage } from "@/components/portal/portal-page";
import { ReviewPanel } from "@/components/portal/review-panel";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/dates";
import { anyHub } from "@/lib/hub";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Reviews" };

export default async function Page() {
  const hub = await anyHub();
  const [rounds, comments, deliverables, projects, estimates] = await Promise.all([
    hub.load("reviewRounds"),
    hub.load("reviewComments"),
    hub.load("deliverables"),
    hub.load("projects"),
    hub.load("estimates"),
  ]);
  const name = (id: string) => projects.find((row) => row.id === id)?.name ?? "";
  const waiting = rounds.filter((row) => row.status === "awaiting_client");
  const decided = rounds.filter((row) => row.status === "approved" || row.status === "changes_requested").sort((a, b) => (b.decidedOn ?? "").localeCompare(a.decidedOn ?? ""));
  const toApprove = estimates.filter((row) => row.status === "sent");

  return (
    <PortalPage title="Reviews & approvals" description="Cuts waiting for your feedback, and estimates waiting for your go-ahead.">
      {toApprove.map((estimate) => (
        <Card key={estimate.id} className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold">
                Estimate {estimate.number}: {estimate.title}
              </h2>
              <p className="text-sm text-muted-foreground">Sent {estimate.sentOn ? formatDate(estimate.sentOn) : ""}{estimate.validUntil ? ` · valid until ${formatDate(estimate.validUntil)}` : ""}</p>
            </div>
            <span className="text-lg font-semibold tabular-nums">{formatMoney(estimate.total.amountCents, estimate.total.currency)}</span>
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {estimate.summaryLines.map((line, index) => (
              <li key={index} className="flex justify-between gap-2">
                <span>
                  {line.description} <span className="text-muted-foreground">× {line.quantity} {line.unit}</span>
                </span>
                <span className="tabular-nums">{formatMoney(line.total.amountCents, line.total.currency)}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            {formatMoney(estimate.subtotal.amountCents, estimate.currency)} plus VAT at {estimate.vatRatePct}%.
          </p>
          <ActionButton action={approveEstimate.bind(null, estimate.id)} label="Approve estimate" variant="default" />
        </Card>
      ))}
      {waiting.map((round) => (
        <ReviewPanel
          key={round.id}
          round={{
            id: round.id,
            title: deliverables.find((row) => row.id === round.deliverableId)?.title ?? "Cut",
            projectName: name(round.projectId),
            round: round.round,
            frameioUrl: round.frameioUrl,
            sentOn: round.sentOn,
            comments: comments.filter((row) => row.roundId === round.id).map((row) => ({ id: row.id, timecode: row.timecode, body: row.body, author: row.author })),
          }}
        />
      ))}
      {waiting.length === 0 && toApprove.length === 0 && <Empty>Nothing waiting for you right now.</Empty>}
      <Panel title="Earlier rounds">
        <List>
          {decided.map((row) => (
            <ListRow key={row.id} title={`${deliverables.find((d) => d.id === row.deliverableId)?.title ?? "Cut"} · round ${row.round}`} meta={`${name(row.projectId)}${row.decidedOn ? ` · ${formatDate(row.decidedOn)}` : ""}`} aside={<StatusPill set="reviewStatus" value={row.status} />} />
          ))}
        </List>
      </Panel>
    </PortalPage>
  );
}
