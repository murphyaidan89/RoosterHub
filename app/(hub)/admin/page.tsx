import type { Metadata } from "next";

import { backupNow, logRestoreTest, restoreStartingRecords } from "@/app/actions/admin";
import { AGENTS } from "@/agents";
import { AgentControls } from "@/components/admin/agent-controls";
import { ApprovalCard } from "@/components/approvals/approval-card";
import { Empty, List, ListRow, Meter, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { StatusPill, TonePill } from "@/components/data/pill";
import { TableBlock } from "@/components/data/table-block";
import { guardSection } from "@/components/page/no-access";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { Card } from "@/components/ui/card";
import { getMondayAdapter } from "@/integrations/monday";
import { approvalCards } from "@/lib/approvals/cards";
import { formatDate, formatDateTime, isoInDays } from "@/lib/dates";
import { getStore } from "@/lib/db";
import { f } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { liveStatus } from "@/lib/integrations-status";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const blocked = guardSection(hub, "admin");
  if (blocked) return blocked;
  const { tab = "agents" } = await searchParams;
  const names = await lookups(hub);
  const [settings, runs, integrations, profiles, backups, restoreTests] = await Promise.all([
    hub.load("agentSettings"),
    hub.load("agentRuns"),
    hub.load("integrations"),
    hub.load("profiles"),
    hub.load("backups"),
    hub.load("restoreTests"),
  ]);
  const month = isoInDays(0).slice(0, 7);
  const storeKind = getStore().kind;

  return (
    <PageBody wide>
      <PageHeader title="Admin" description="Agents and their limits, the approval log, integrations, users and access, and backups.">
        <Tabs
          base="/admin"
          active={tab}
          tabs={[
            { id: "agents", label: "Agents" },
            { id: "runs", label: "Agent runs" },
            { id: "log", label: "Approval log" },
            { id: "integrations", label: "Integrations" },
            { id: "users", label: "Users & access" },
            { id: "backups", label: "Backups" },
            { id: "workspace", label: "Workspace" },
          ]}
        />
      </PageHeader>

      {tab === "agents" && (
        <div className="grid gap-4 xl:grid-cols-2">
          {AGENTS.map((agent) => {
            const setting = settings.find((row) => row.agent === agent.id);
            const budget = setting?.monthlyBudget.amountCents ?? agent.monthlyBudgetCents;
            const spent = runs.filter((row) => row.agent === agent.id && row.date.startsWith(month)).reduce((sum, row) => sum + row.cost.amountCents, 0);
            const paused = setting?.paused ?? false;
            return (
              <Card key={agent.id} className="flex flex-col gap-3 p-5" data-testid={`agent-${agent.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{agent.name}</h3>
                    <p className="text-sm text-muted-foreground">{agent.purpose}</p>
                  </div>
                  <TonePill tone={paused ? "warn" : "good"}>{paused ? "Paused" : "On"}</TonePill>
                </div>
                <div className="text-xs text-muted-foreground">
                  Model {setting?.model ?? agent.model} · owner {agent.owner}
                  {agent.schedule ? ` · runs on a schedule (${agent.schedule})` : " · runs when asked"}
                  {agent.touchesMoneyOrMessages ? " · always drafts for approval" : ""}
                </div>
                <Meter pct={(spent / Math.max(1, budget)) * 100} warnAt={80} badAt={100} label={`${formatMoney(spent, "EUR")} of ${formatMoney(budget, "EUR")} this month`} />
                <AgentControls agentId={agent.id} paused={paused} level={setting?.level ?? agent.level} budgetEuro={budget / 100} maxLevel={agent.touchesMoneyOrMessages ? 2 : 3} />
              </Card>
            );
          })}
        </div>
      )}

      {tab === "runs" && (
        <TableBlock
          hub={hub}
          table="agentRuns"
          tableKey="agentRuns"
          rows={plain(runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt)))}
          fields={[
            f.text("agentName", "Agent", { width: "11rem", editable: false }),
            f.datetime("startedAt", "When"),
            f.text("trigger", "Trigger", { editable: false }),
            f.sel("status", "Status", "agentRunStatus", { editable: false }),
            f.text("output", "Output", { width: "22rem", editable: false }),
            f.text("model", "Model", { editable: false, hidden: true }),
            f.num("tokens", "Tokens", { editable: false }),
            f.money("cost", "Cost", { editable: false }),
            f.bool("mock", "Built-in drafting", { editable: false, hidden: true }),
            f.ref("requestedBy", "Asked by", names.people, undefined, { editable: false }),
          ]}
          titleField="agentName"
          views={["grid"]}
          presets={[{ name: "By agent", config: { groupBy: "agentName" } }]}
        />
      )}

      {tab === "log" && <ApprovalLog hub={hub} />}

      {tab === "integrations" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {integrations.map((row) => {
            const status = liveStatus(row);
            return (
              <Card key={row.id} className="flex flex-col gap-2 p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{row.name}</h3>
                  <StatusPill set="integrationStatus" value={status} />
                </div>
                <p className="text-sm text-muted-foreground">{row.purpose}</p>
                <p className="text-xs text-muted-foreground">
                  {status === "connected"
                    ? `Connected${row.lastSyncAt ? `, last sync ${formatDateTime(row.lastSyncAt)}` : ""}.`
                    : `Runs on the hub's built-in data until connected. Needs ${row.envKeys.map((key) => key).join(", ")} in the Vercel settings.`}
                </p>
              </Card>
            );
          })}
        </div>
      )}

      {tab === "users" && (
        <TableBlock
          hub={hub}
          table="profiles"
          tableKey="profiles"
          rows={plain(profiles)}
          fields={[
            f.text("fullName", "Name", { width: "13rem" }),
            f.text("email", "Email", { editable: false }),
            f.sel("role", "Access", "role"),
            f.text("company", "Company"),
            f.bool("active", "Active"),
            f.date("accessExpiresAt", "Access ends"),
            f.bool("twoFactor", "Two-step sign-in"),
            f.datetime("lastSignIn", "Last signed in"),
          ]}
          titleField="fullName"
          views={["grid"]}
          presets={[
            { name: "By access level", config: { groupBy: "role" } },
            { name: "Freelancers and clients", config: { filters: { role: "freelance" } } },
          ]}
        />
      )}

      {tab === "backups" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <ActionButton action={backupNow} label="Back up now" variant="default" />
            <ActionButton action={logRestoreTest.bind(null, "passed")} label="Log a passed restore test" />
          </div>
          <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
            <Panel title="Backups" description="Every Sunday at 02:00, all tables exported, checksummed and kept in two places.">
              <List>
                {backups
                  .sort((a, b) => b.runAt.localeCompare(a.runAt))
                  .slice(0, 12)
                  .map((row) => (
                    <ListRow
                      key={row.id}
                      title={`${formatDateTime(row.runAt)} · ${row.kind === "weekly" ? "Weekly" : "Manual"}`}
                      meta={`${row.rows.toLocaleString("en-IE")} records, ${row.tables} tables, ${row.sizeMb} MB${row.checksum ? ` · ${row.checksum}` : ""}${row.note ? ` · ${row.note}` : ""}`}
                      aside={<StatusPill set="backupStatus" value={row.status} />}
                    />
                  ))}
              </List>
            </Panel>
            <Panel title="Restore tests" description="Restore to a scratch database once a quarter and check it.">
              <List>
                {restoreTests.map((row) => (
                  <ListRow key={row.id} title={formatDate(row.date)} meta={`${row.byName}${row.note ? ` · ${row.note}` : ""}`} aside={<TonePill tone={row.result === "passed" ? "good" : "bad"}>{row.result === "passed" ? "Passed" : "Failed"}</TonePill>} />
                ))}
              </List>
              {restoreTests.length === 0 && <Empty>No restore tests yet.</Empty>}
            </Panel>
          </div>
        </div>
      )}

      {tab === "workspace" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Data">
            <div className="flex flex-col gap-3 text-sm">
              <p>
                {storeKind === "supabase"
                  ? "Records are stored in the hub's Supabase database (EU)."
                  : "Records are held by the app itself until the Supabase database is connected, so changes reset when the app restarts or redeploys."}
              </p>
              <p className="text-muted-foreground">Put every project, client, crew member and record back to the starting set. Use this before showing the hub to someone new.</p>
              <ActionButton action={restoreStartingRecords} label="Restore starting records" confirm="Put every record back to the starting set? Changes made since will be lost." />
            </div>
          </Panel>
          <MondayImport />
          <Panel title="AI use policy">
            <ul className="ml-4 list-disc space-y-1.5 text-sm">
              <li>Agents draft, people decide. Anything sent to a client or crew, anything that moves money and any change to usage rights waits for approval.</li>
              <li>Everything an agent writes is labelled as AI, in the hub and on messages that leave it (EU AI Act Article 50).</li>
              <li>Agents only see what the person asking can see. Freelancers and clients never see rates, budgets or internal notes.</li>
              <li>Every run is logged with its cost. Each agent has a monthly budget; it alerts at 80% and pauses at 100%.</li>
              <li>No client footage or personal data is used to train models.</li>
            </ul>
          </Panel>
        </div>
      )}
    </PageBody>
  );
}

async function ApprovalLog({ hub }: { hub: Awaited<ReturnType<typeof staffHub>> }) {
  const cards = await approvalCards(hub, (row) => row.status !== "pending");
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {cards.map((card) => (
        <ApprovalCard key={card.id} approval={card} compact />
      ))}
      {cards.length === 0 && <Empty>Nothing decided yet.</Empty>}
    </div>
  );
}

async function MondayImport() {
  const boards = await getMondayAdapter().boards();
  return (
    <Panel title="Import from Monday.com" description="One-off move of the old boards. Each item becomes a project or task with its owner and dates.">
      <List>
        {boards.map((board) => (
          <ListRow key={board.id} title={board.name} meta={`${board.items} items · ${board.owners} owners · updated ${formatDate(board.lastUpdated)}`} />
        ))}
      </List>
      <p className="mt-3 text-xs text-muted-foreground">The import runs once the Monday token is added in Integrations. Items already imported keep their Monday ID so nothing is duplicated.</p>
    </Panel>
  );
}
