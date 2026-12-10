import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { f } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "projects" } = await searchParams;
  const names = await lookups(hub);
  const [projects, tasks, locations] = await Promise.all([hub.load("projects"), hub.load("tasks"), hub.load("locations")]);
  const locationNames = Object.fromEntries(locations.map((row) => [row.id, row.name]));
  const active = projects.filter((row) => row.stage !== "wrapped");

  const projectFields = [
    f.text("name", "Project", { width: "18rem" }),
    f.ref("clientId", "Client", names.clients, undefined, { editable: false }),
    f.sel("stage", "Stage", "projectStage"),
    f.sel("health", "Health", "health"),
    f.sel("template", "Template", "template", { editable: false }),
    f.sel("tier", "Tier", "tier", { hidden: true }),
    f.ref("producerId", "Producer", names.people),
    f.date("startDate", "Start"),
    f.date("endDate", "End"),
    f.text("nextMilestone", "Next milestone"),
    f.ref("locationId", "Location", locationNames, undefined, { hidden: true }),
    f.long("summary", "Summary"),
  ];

  const taskFields = [
    f.text("title", "Task", { width: "20rem" }),
    f.ref("projectId", "Project", names.projects, "/projects/{id}", { editable: false }),
    f.sel("status", "Status", "taskStatus"),
    f.sel("phase", "Phase", "phase"),
    f.ref("assigneeId", "Owner", names.people),
    f.date("due", "Due"),
    f.date("start", "Start", { hidden: true }),
    f.sel("priority", "Priority", "priority"),
    f.long("notes", "Notes"),
  ];

  return (
    <PageBody wide>
      <PageHeader
        title="Projects"
        description="Every project from template to wrap. Open one for its tasks, timeline, deck, shoot days, crew and deliverables."
        actions={
          <Button asChild size="sm">
            <Link href="/projects/new">
              <Plus className="size-4" /> New project
            </Link>
          </Button>
        }
      >
        <Tabs
          base="/projects"
          active={tab}
          tabs={[
            { id: "projects", label: "Projects", count: active.length },
            { id: "tasks", label: "All tasks", count: tasks.filter((row) => row.status !== "done").length },
            { id: "mine", label: "My tasks", count: tasks.filter((row) => row.assigneeId === hub.user.id && row.status !== "done").length },
          ]}
        />
      </PageHeader>
      {tab === "projects" && (
        <TableBlock
          hub={hub}
          table="projects"
          tableKey="projects"
          rows={plain(projects)}
          fields={projectFields}
          titleField="name"
          views={["grid", "kanban", "gantt", "gallery", "calendar"]}
          kanbanField="stage"
          dateField="endDate"
          startField="startDate"
          endField="endDate"
          galleryFields={["clientId", "stage", "health", "nextMilestone"]}
          href="/projects/{id}"
          presets={[
            { name: "Active projects", config: { view: "grid", filters: {}, groupBy: "stage" } },
            { name: "At risk", config: { view: "grid", filters: { health: "at_risk" } } },
            { name: "Timeline", config: { view: "gantt" } },
          ]}
        />
      )}
      {(tab === "tasks" || tab === "mine") && (
        <TableBlock
          hub={hub}
          table="tasks"
          tableKey={tab === "mine" ? "tasks:mine" : "tasks"}
          rows={plain(tab === "mine" ? tasks.filter((row) => row.assigneeId === hub.user.id) : tasks)}
          fields={taskFields}
          titleField="title"
          views={["grid", "kanban", "calendar", "gantt"]}
          kanbanField="status"
          dateField="due"
          startField="start"
          endField="due"
          presets={[
            { name: "Open tasks", config: { filters: { status: "todo" } } },
            { name: "Blocked", config: { filters: { status: "blocked" } } },
            { name: "By project", config: { view: "grid", groupBy: "projectId" } },
          ]}
        />
      )}
    </PageBody>
  );
}
