import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";

import { draftReviewTasks } from "@/app/actions/agents";
import { pullFrameioComments } from "@/app/actions/post";
import { frameioConnected } from "@/integrations/frameio";
import { Empty, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { StatusPill, TonePill } from "@/components/data/pill";
import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { reviewRoundFields } from "@/lib/field-sets";
import { f } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";
import { POST_TABS } from "@/lib/nav/post-tabs";

export const metadata: Metadata = { title: "Client reviews · Post & reviews" };

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "active" } = await searchParams;
  const names = await lookups(hub);
  const [rounds, comments] = await Promise.all([hub.load("reviewRounds"), hub.load("reviewComments")]);
  const frameioLive = await frameioConnected();
  const active = rounds.filter((row) => row.status === "awaiting_client" || (row.status === "changes_requested" && !row.tasksCreated) || row.status === "internal_review");

  return (
    <PageBody wide>
      <PageHeader title="Post & reviews" description="Client review rounds in Frame.io. When a client asks for changes, the review agent turns their comments into editor tasks for you to approve.">
        <Tabs
          base="/reviews"
          active={tab}
          tabs={[
            ...POST_TABS,
            { id: "active", label: "Client reviews", count: active.length },
            { id: "all", label: "All rounds" },
            { id: "comments", label: "Review comments", count: comments.filter((row) => !row.resolved).length },
          ]}
        />
      </PageHeader>

      {tab === "active" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {active.map((round) => {
            const roundComments = comments.filter((row) => row.roundId === round.id);
            const open = roundComments.filter((row) => !row.resolved && !row.taskId);
            return (
              <Panel key={round.id} title={`${names.deliverables[round.deliverableId] ?? "Cut"} · round ${round.round}`} description={`${names.projects[round.projectId]}${round.sentOn ? ` · sent ${formatDate(round.sentOn)}` : ""}`}>
                <div className="flex flex-col gap-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill set="reviewStatus" value={round.status} />
                    {round.tasksCreated && <TonePill tone="good">Tasks created</TonePill>}
                    <Button asChild size="sm" variant="ghost">
                      <a href={round.frameioUrl} target="_blank" rel="noreferrer">
                        Open in Frame.io <ExternalLink className="size-3" />
                      </a>
                    </Button>
                    {frameioLive && <ActionButton action={pullFrameioComments.bind(null, round.id)} label="Pull comments" variant="ghost" />}
                  </div>
                  {roundComments.length > 0 ? (
                    <ul className="flex flex-col gap-1.5">
                      {roundComments.map((comment) => (
                        <li key={comment.id} className="flex gap-2">
                          <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground">{comment.timecode}</span>
                          <span className={comment.resolved ? "text-muted-foreground line-through" : ""}>
                            {comment.body} <span className="text-xs text-muted-foreground">({comment.author})</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">No comments yet.</p>
                  )}
                  {round.status === "changes_requested" && open.length > 0 && (
                    <ActionButton action={draftReviewTasks.bind(null, round.id)} label={`Turn ${open.length} comment${open.length === 1 ? "" : "s"} into editor tasks`} ai variant="default" />
                  )}
                </div>
              </Panel>
            );
          })}
          {active.length === 0 && <Empty>No open review rounds.</Empty>}
        </div>
      )}

      {tab === "all" && (
        <TableBlock hub={hub} table="reviewRounds" tableKey="reviewRounds" rows={plain(rounds)} fields={reviewRoundFields(names)} titleField="round" views={["grid", "kanban", "gantt"]} kanbanField="status" startField="sentOn" endField="decidedOn" ganttSubField="projectId" presets={[{ name: "By project", config: { groupBy: "projectId" } }, { name: "Timeline by project", config: { view: "gantt", groupBy: "projectId" } }]} />
      )}

      {tab === "comments" && (
        <TableBlock
          hub={hub}
          table="reviewComments"
          tableKey="reviewComments"
          rows={plain(comments)}
          fields={[
            f.text("body", "Comment", { width: "24rem" }),
            f.text("timecode", "Timecode"),
            f.text("author", "From"),
            f.ref("projectId", "Project", names.projects, "/projects/{id}", { editable: false }),
            f.bool("resolved", "Resolved"),
          ]}
          titleField="body"
          views={["grid"]}
          presets={[{ name: "Open", config: { filters: {} } }]}
        />
      )}
    </PageBody>
  );
}
