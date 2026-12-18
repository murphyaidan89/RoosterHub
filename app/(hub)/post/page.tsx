import type { Metadata } from "next";

import { signOffAndSend } from "@/app/actions/post";
import { Empty, List, ListRow, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { StatusPill, TonePill } from "@/components/data/pill";
import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { formatDate } from "@/lib/dates";
import { deliverableFields } from "@/lib/field-sets";
import { lookups, plain, staffHub } from "@/lib/hub";
import { REVIEW_TABS } from "@/lib/nav/post-tabs";

export const metadata: Metadata = { title: "Post & reviews" };

export default async function PostPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "board" } = await searchParams;
  const names = await lookups(hub);
  const deliverables = await hub.load("deliverables");
  const open = deliverables.filter((row) => row.status !== "delivered");
  const gate = deliverables.filter((row) => row.status === "internal_review");

  return (
    <PageBody wide>
      <PageHeader title="Post & reviews" description="The edit board, the internal review gate, every deliverable across projects and the client review rounds.">
        <Tabs
          base="/post"
          active={tab}
          tabs={[
            { id: "board", label: "Edit board", count: open.length },
            { id: "gate", label: "Internal review", count: gate.length },
            { id: "matrix", label: "Deliverables matrix" },
            ...REVIEW_TABS,
          ]}
        />
      </PageHeader>

      {tab === "board" && (
        <TableBlock
          hub={hub}
          table="deliverables"
          tableKey="deliverables:board"
          rows={plain(open)}
          fields={deliverableFields(names)}
          titleField="title"
          views={["kanban", "grid", "calendar", "gantt", "gallery"]}
          kanbanField="editStage"
          dateField="due"
          ganttMilestones
          ganttSubField="projectId"
          galleryFields={["projectId", "platform", "aspect", "status"]}
          presets={[
            { name: "Mine", config: { view: "kanban", filters: { editorId: hub.user.id } } },
            { name: "Due soon", config: { view: "grid", sort: { key: "due", dir: "asc" } } },
            { name: "Deadlines by project", config: { view: "gantt", groupBy: "projectId" } },
          ]}
        />
      )}

      {tab === "gate" && (
        <div className="flex flex-col gap-4">
          <p className="max-w-3xl text-sm text-muted-foreground">
            Nothing goes to a client until someone other than the editor has watched it through and QC has passed: spelling, captions, safe areas, loudness and the brand mandatories.
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            {gate.map((row) => (
              <Panel key={row.id} title={row.title} description={`${names.projects[row.projectId]} · v${row.version} · due ${formatDate(row.due)}`}>
                <div className="flex flex-col gap-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <StatusPill set="editStage" value={row.editStage} />
                    <TonePill tone={row.qcPassed ? "good" : "warn"}>{row.qcPassed ? "QC passed" : "QC not done"}</TonePill>
                    {row.aiAssisted && <TonePill tone="accent">AI-assisted</TonePill>}
                  </div>
                  <span className="text-muted-foreground">
                    Editor: {names.people[row.editorId ?? ""] ?? "unassigned"} · {row.platform}, {row.aspect}, {row.durationSec}s
                  </span>
                  <ActionButton action={signOffAndSend.bind(null, row.id)} label="Sign off and send to client" variant="default" />
                </div>
              </Panel>
            ))}
          </div>
          {gate.length === 0 && <Empty>Nothing waiting for internal review.</Empty>}
          <Panel title="Recently sent to clients">
            <List>
              {deliverables
                .filter((row) => row.reviewSentOn)
                .sort((a, b) => (b.reviewSentOn ?? "").localeCompare(a.reviewSentOn ?? ""))
                .slice(0, 6)
                .map((row) => (
                  <ListRow key={row.id} title={row.title} meta={`${names.projects[row.projectId]} · round ${row.reviewRound} · sent ${formatDate(row.reviewSentOn!)} · signed off by ${names.people[row.internalApprovedBy ?? ""] ?? "—"}`} aside={<StatusPill set="deliverableStatus" value={row.status} />} />
                ))}
            </List>
          </Panel>
        </div>
      )}

      {tab === "matrix" && (
        <TableBlock
          hub={hub}
          table="deliverables"
          tableKey="deliverables"
          rows={plain(deliverables)}
          fields={deliverableFields(names)}
          titleField="title"
          views={["grid", "kanban", "gantt", "gallery"]}
          kanbanField="status"
          dateField="due"
          ganttMilestones
          ganttSubField="platform"
          galleryFields={["projectId", "platform", "aspect", "status"]}
          presets={[
            { name: "By project", config: { groupBy: "projectId" } },
            { name: "By platform", config: { groupBy: "platform" } },
            { name: "Deadlines by project", config: { view: "gantt", groupBy: "projectId" } },
          ]}
        />
      )}
    </PageBody>
  );
}
