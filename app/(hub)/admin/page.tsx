import type { Metadata } from "next";

import { backupNow, logRestoreTest, restoreStartingRecords, tidyNamesToTitleCase } from "@/app/actions/admin";
import { enableMondayAutoSync, fillMondayWithDemo, syncFromMonday } from "@/app/actions/monday";
import { AddAgentForm } from "@/components/admin/add-agent-form";
import { AgentControls } from "@/components/admin/agent-controls";
import { AgentRunNow } from "@/components/admin/agent-run-now";
import { GoogleConnection } from "@/components/admin/google-connection";
import { IntegrationCard } from "@/components/admin/integration-card";
import { googleConnectionSummary } from "@/integrations/google/outbox";
import { ApprovalCard } from "@/components/approvals/approval-card";
import { Empty, List, ListRow, Meter, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { DriveTemplateEditor } from "@/components/admin/drive-template-editor";
import { loadDriveTemplate } from "@/lib/drive/project-files";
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
import { allAgents } from "@/lib/ai/agents";
import { aiIsLive, resolveModel } from "@/lib/ai/router";
import { canRunNow } from "@/lib/ai/run-now";
import { integrationCatalog } from "@/lib/integrations/catalog";
import { autoSyncStatus } from "@/lib/monday/webhook";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Settings" };

const CONNECT_RESULTS: Record<string, string> = {
  connected: "is connected.",
  cancelled: "wasn't connected: the sign-in was cancelled.",
  "not-configured": "isn't set up yet. Add its keys in Vercel first (steps on its card).",
  "no-organisation": "connected, but no organisation was picked. Press Connect again and choose one.",
  "no-account": "connected, but no Frame.io account was found for that Adobe ID.",
  error: "couldn't connect. Check the redirect address in its developer settings matches the one on its card, then try again.",
};

/** Where each built-in agent is started from, so the team can find it. */
const RUNS_FROM: Record<string, string> = {
  digest: "Home → Today (refresh button)",
  estimate: "Clients & sales → a lead → Draft estimate",
  deck: "a project → Deck → Redraft AI sections, and on every new project",
  "crew-finder": "Crew → Find crew near the shoot",
  weather: "a shoot day → Check weather now",
  "call-sheet": "a shoot day → Draft call sheet",
  "review-feedback": "Reviews → Turn comments into editor tasks",
  email: "Inbox → a thread → Send for approval",
  "invoice-chaser": "Finance → an invoice → Draft reminder",
  "ask-hub": "the Ask the Hub box at the top of every page",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; frameio?: string; xero?: string; google?: string }> }) {
  const hub = await staffHub();
  const blocked = guardSection(hub, "admin");
  if (blocked) return blocked;
  const params = await searchParams;
  const { tab = "agents" } = params;
  const catalog = tab === "integrations" ? await integrationCatalog() : [];
  const google = tab === "integrations" ? await googleConnectionSummary(hub.user) : null;
  const connectResult = params.frameio ? `Frame.io ${CONNECT_RESULTS[params.frameio] ?? "returned."}` : params.xero ? `Xero ${CONNECT_RESULTS[params.xero] ?? "returned."}` : null;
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
  const agents = tab === "agents" ? await allAgents() : [];
  const live = aiIsLive();
  const storeKind = getStore().kind;

  return (
    <PageBody wide>
      <PageHeader title="Settings" description="Agents and their limits, the approval log, integrations, users and access, and backups.">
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
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-sm text-muted-foreground" data-testid="ai-status">
              {live
                ? `AI is connected: agents write with Grok (${resolveModel("xai:grok-4").modelId} unless an agent picks another model).`
                : "AI isn't connected yet: no XAI_API_KEY is set in Vercel, so every agent writes built-in drafts from the records instead of using Grok. Settings → Integrations has the steps."}
            </p>
            <AddAgentForm />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {agents.map((agent) => {
              const setting = settings.find((row) => row.agent === agent.id);
              const budget = setting?.monthlyBudget.amountCents ?? agent.monthlyBudgetCents;
              const agentRuns = runs.filter((row) => row.agent === agent.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
              const spent = agentRuns.filter((row) => row.date.startsWith(month)).reduce((sum, row) => sum + row.cost.amountCents, 0);
              const last = agentRuns[0];
              const paused = setting?.paused ?? false;
              return (
                <Card key={agent.id} className="flex flex-col gap-3 p-5" data-testid={`agent-${agent.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">
                        {agent.name}
                        {agent.custom && <span className="ml-2 text-xs font-normal text-muted-foreground">added by {agent.owner}</span>}
                      </h3>
                      <p className="text-sm text-muted-foreground">{agent.purpose}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <TonePill tone={paused ? "warn" : "good"}>{paused ? "Paused" : "On"}</TonePill>
                      <TonePill tone={live ? "good" : "muted"}>{live ? "Live AI" : "Built-in drafts"}</TonePill>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Model {setting?.model ?? agent.model} · owner {agent.owner}
                    {agent.custom ? " · runs from this card" : RUNS_FROM[agent.id] ? ` · runs from ${RUNS_FROM[agent.id]}` : agent.schedule ? " · runs from this card and the daily run" : ""}
                    {agent.touchesMoneyOrMessages ? " · always drafts for approval" : ""}
                    {last ? ` · last ran ${formatDateTime(last.startedAt)}${last.mock ? " (built-in draft)" : " (live AI)"}` : " · hasn't run yet"}
                  </div>
                  <Meter pct={(spent / Math.max(1, budget)) * 100} warnAt={80} badAt={100} label={`${formatMoney(spent, "EUR")} of ${formatMoney(budget, "EUR")} this month`} />
                  <AgentControls agentId={agent.id} paused={paused} level={setting?.level ?? agent.level} budgetEuro={budget / 100} maxLevel={agent.touchesMoneyOrMessages ? 2 : 3} />
                  {canRunNow(agent) && <AgentRunNow agentId={agent.id} custom={agent.custom} />}
                </Card>
              );
            })}
          </div>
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
        <div className="flex flex-col gap-4">
          {connectResult && <p className="rounded-md border bg-muted/40 p-3 text-sm" data-testid="integration-result">{connectResult}</p>}
          <div className="grid gap-4 lg:grid-cols-2">
            {catalog.map((entry) => (
              <IntegrationCard key={entry.key} entry={entry}>
                {entry.key === "google" && google && <GoogleConnection summary={google} notice={params.google} />}
              </IntegrationCard>
            ))}
            <MondayPanel lastSyncAt={integrations.find((row) => row.key === "monday")?.lastSyncAt ?? null} error={integrations.find((row) => row.key === "monday")?.error ?? null} />
          </div>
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
          <Panel title="Project folders in Google Drive" className="lg:col-span-2" testId="drive-template-panel">
            <DriveTemplateEditor initial={await loadDriveTemplate()} canEdit={hub.isLeadership} />
          </Panel>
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
          <Panel title="Names in title case">
            <div className="flex flex-col gap-3 text-sm">
              <p>New names, projects, tasks and deliverables are saved in title case, e.g. &ldquo;Summer Membership Film&rdquo;. Codes and formats like M26-4821, 9:16 and Frame.io are left as they are.</p>
              <p className="text-muted-foreground">Tidy the ones already in the hub the same way. Each change shows in the record&apos;s history.</p>
              {hub.isLeadership && <ActionButton action={tidyNamesToTitleCase} label="Put existing names in title case" confirm="Change every name, project, task and deliverable already in the hub to title case?" />}
            </div>
          </Panel>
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

async function MondayPanel({ lastSyncAt, error }: { lastSyncAt: string | null; error: string | null }) {
  const monday = getMondayAdapter();
  let account: Awaited<ReturnType<typeof monday.account>> | null = null;
  let boards: Awaited<ReturnType<typeof monday.boards>> = [];
  let problem: string | null = null;
  try {
    [account, boards] = await Promise.all([monday.account(), monday.boards()]);
  } catch (caught) {
    problem = caught instanceof Error ? caught.message : "Couldn't read Monday.com.";
  }
  // Which linked boards already send their changes to the hub.
  let auto: { on: string[]; off: string[] } | null = null;
  if (monday.live && !problem) {
    try {
      const status = await autoSyncStatus(monday);
      auto = { on: status.filter((row) => row.missing.length === 0).map((row) => row.board.name), off: status.filter((row) => row.missing.length > 0).map((row) => row.board.name) };
    } catch {
      auto = null;
    }
  }
  const order = { projects: 0, tasks: 1, project: 2, other: 3 } as const;
  const shown = [...boards].sort((a, b) => order[a.kind] - order[b.kind]).slice(0, 12);
  return (
    <Panel
      title="Monday.com"
      className="lg:col-span-2"
      testId="monday-panel"
      description={
        monday.live
          ? `Reading ${account?.name ?? "your Monday account"}${account ? ` as ${account.userName}` : ""}. Every board comes in: a board with "Projects", "Jobs" or "Productions" in its name brings each item in as a project, a board with "Tasks" brings in tasks, and any other board becomes one project with its items as tasks. Changes go both ways: edits in Monday come into the hub, and edits to linked tasks and projects in the hub go back to Monday.`
          : "Not connected to your Monday account yet, so this shows the hub's built-in copy of the Rooster boards, which match the starting records. Add MONDAY_API_TOKEN in Vercel to read your own Monday account (docs/setup-monday.md)."
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <TonePill tone={problem ? "bad" : monday.live ? "good" : "neutral"}>{problem ? "Can't reach Monday" : monday.live ? "Connected" : "Built-in boards"}</TonePill>
          <span>{lastSyncAt ? `Last synced ${formatDateTime(lastSyncAt)}` : "Not synced yet"}</span>
          {error && !problem && <span className="text-destructive">Last sync failed: {error}</span>}
          {auto && auto.on.length > 0 && auto.off.length === 0 && <TonePill tone="good">Automatic updates on</TonePill>}
          {auto && auto.off.length > 0 && <TonePill tone="warn">Automatic updates off{auto.on.length ? ` for ${auto.off.join(", ")}` : ""}</TonePill>}
        </div>
        {problem ? (
          <p className="text-sm text-destructive">{problem}</p>
        ) : (
          <List>
            {shown.map((board) => (
              <ListRow
                key={board.id}
                title={board.url ? <a href={board.url} target="_blank" rel="noreferrer" className="hover:underline">{board.name}</a> : board.name}
                meta={`${board.items} item${board.items === 1 ? "" : "s"}${board.updatedAt ? ` · updated ${formatDate(board.updatedAt)}` : ""}`}
                aside={<TonePill tone={board.kind === "other" ? "neutral" : "info"} icon={false}>{board.kind === "projects" ? "Each item a project" : board.kind === "tasks" ? "Tasks" : board.kind === "project" ? "One project" : "Not synced"}</TonePill>}
              />
            ))}
            {boards.length > shown.length && <ListRow title={`and ${boards.length - shown.length} more board${boards.length - shown.length === 1 ? "" : "s"}`} />}
            {shown.length === 0 && <Empty>No boards in this Monday account yet. Use “Add Rooster boards to Monday” to add the hub’s projects and tasks.</Empty>}
          </List>
        )}
        <div className="flex flex-wrap gap-3">
          <ActionButton action={syncFromMonday} label="Sync from Monday" variant="default" />
          {auto && auto.off.length > 0 && <ActionButton action={enableMondayAutoSync} label="Turn on automatic updates" variant="default" />}
          {monday.live && <ActionButton action={fillMondayWithDemo} label="Add Rooster boards to Monday" confirm="Add two boards, Rooster · Projects and Rooster · Tasks, filled with the hub's starting projects and tasks, to your Monday account? Boards with those names already there are left alone." />}
        </div>
        <p className="text-xs text-muted-foreground">
          With automatic updates on, Monday tells the hub about each change within seconds, and a catch-up sync runs early every morning in case one was missed. Items are matched by their Monday ID, so nothing is duplicated, and tasks that only exist in Monday are added. Nothing in the hub is deleted.
        </p>
      </div>
    </Panel>
  );
}
