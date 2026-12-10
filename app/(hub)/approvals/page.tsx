import type { Metadata } from "next";

import { ApprovalCard } from "@/components/approvals/approval-card";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { approvalCards } from "@/lib/approvals/cards";
import { staffHub } from "@/lib/hub";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "waiting" } = await searchParams;
  const cards = await approvalCards(hub);
  const waiting = cards.filter((card) => card.status === "pending");
  const mine = waiting.filter((card) => card.canDecide);
  const shown = tab === "done" ? cards.filter((card) => card.status !== "pending") : tab === "all" ? cards : waiting;

  return (
    <PageBody>
      <PageHeader
        title="Approvals"
        description="Everything an agent wants to send or change waits here until someone decides. Messages to clients and crew, anything involving money and any change to usage rights always need a person."
      >
        <Tabs
          base="/approvals"
          active={tab}
          tabs={[
            { id: "waiting", label: "Waiting", count: waiting.length },
            { id: "done", label: "Decided" },
            { id: "all", label: "All" },
          ]}
        />
      </PageHeader>
      {tab === "waiting" && mine.length < waiting.length && (
        <p className="mb-4 text-sm text-muted-foreground">{waiting.length - mine.length} more are waiting on Leadership & Ops.</p>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {shown.map((card) => (
          <ApprovalCard key={card.id} approval={card} />
        ))}
      </div>
      {shown.length === 0 && <p className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">Nothing waiting on you. Nice.</p>}
    </PageBody>
  );
}
