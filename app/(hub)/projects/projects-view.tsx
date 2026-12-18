import Link from "next/link";
import { Plus } from "lucide-react";

import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { taskFields } from "@/lib/field-sets";
import { f } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";

/** Projects page (all projects) and My Projects (only yours) share this view. */
export type ProjectsScope = "all" | "mine";

export async function ProjectsView({ scope, tab = "projects" }: { scope: ProjectsScope; tab?: string }) {
  const hub = await staffHub();
  const names = await lookups(hub);
  const [allProjects, allTasks, locations, assignments] = await Promise.all([hub.load("projects"), hub.load("tasks"), hub.load("locations"), hub.load("assignments")]);
  // "Mine": I produce it, I'm booked on it in the resource planner, or I have a task on it.
  const me = hub.user.id;
  const mineIds = new Set([
    ...allProjects.filter((row) => row.producerId === me).map((row) => row.id),
    ...assignments.filter((row) => row.personId === me).map((row) => row.projectId),
    ...allTasks.filter((row) => row.assigneeId === me).map((row) => row.projectId),
  ]);
  const archived = allProjects.filter((row) => row.archivedAt);
  const live = allProjects.filter((row) => !row.archivedAt);
  const projects = scope === "mine" ? live.filter((row) => mineIds.has(row.id)) : live;
  const archivedIds = new Set(archived.map((row) => row.id));
  const tasks = (scope === "mine" ? allTasks.filter((row) => mineIds.has(row.projectId)) : allTasks).filter((row) => !archivedIds.has(row.projectId));
  const base = scope === "mine" ? "/my-projects" : "/projects";
  const locationNames = Object.fromEntries(locations.map((row) => [row.id, row.name]));
  const active = projects.filter((row) => row.stage !== "wrapped");

  const projectFields = [
    f.text("code", "Code", { width: "6.5rem", editable: false }),
    f.text("name", "Project", { width: "20rem" }),
    f.ref("clientId", "Client", names.clients),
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


  return (
    <PageBody wide>
      <PageHeader
        title={scope === "mine" ? "My work" : "Projects"}
        description={
          scope === "mine"
            ? "Your tasks, and the projects you produce, are booked on in the resource planner, or have a task on."
            : "Every project from template to wrap. Open one for its tasks, timeline, deck, shoot days, crew and deliverables."
        }
        actions={
          <Button asChild size="lg" variant="highlight" className="text-base">
            <Link href="/projects/new" data-testid="new-project">
              <Plus className="size-5" strokeWidth={2.5} /> New Project
            </Link>
          </Button>
        }
      >
        <Tabs
          base={base}
          active={tab}
          tabs={(() => {
            const projectsTab = { id: "projects", label: scope === "mine" ? "My projects" : "Projects", count: active.length };
            const tasksTab = { id: "tasks", label: scope === "mine" ? "Tasks on my projects" : "All tasks", count: tasks.filter((row) => row.status !== "done").length };
            const mineTab = { id: "mine", label: "My tasks", count: tasks.filter((row) => row.assigneeId === hub.user.id && row.status !== "done").length };
            const archivedTab = { id: "archived", label: "Archived", count: archived.length };
            return scope === "mine" ? [mineTab, projectsTab, tasksTab] : [projectsTab, tasksTab, mineTab, archivedTab];
          })()}
        />
      </PageHeader>
      {tab === "projects" && (
        <TableBlock
          hub={hub}
          table="projects"
          tableKey={scope === "mine" ? "projects:mine" : "projects"}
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
            { name: "Timeline by client", config: { view: "gantt", groupBy: "clientId" } },
          ]}
        />
      )}
      {tab === "archived" && scope !== "mine" && (
        <TableBlock
          hub={hub}
          table="projects"
          tableKey="projects:archived"
          rows={plain(archived)}
          fields={projectFields.map((field) => ({ ...field, editable: false }))}
          titleField="name"
          views={["grid"]}
          href="/projects/{id}"
        />
      )}
      {(tab === "tasks" || tab === "mine") && (
        <TableBlock
          key={tab}
          hub={hub}
          table="tasks"
          tableKey={tab === "mine" ? "tasks:mine" : scope === "mine" ? "tasks:my-projects" : "tasks"}
          rows={plain(tab === "mine" ? tasks.filter((row) => row.assigneeId === hub.user.id) : tasks)}
          titleField="title"
          fields={taskFields(names)}
          views={["grid", "kanban", "calendar", "gantt", "form"]}
          defaultView="grid"
          defaultGroupBy="projectId"
          canCreate
          createLabel="New task"
          createDefaults={{ status: "todo", priority: "normal", phase: "pre_production", ...(tab === "mine" ? { assigneeId: hub.user.id } : {}) }}
          kanbanField="status"
          dateField="due"
          startField="start"
          endField="due"
          ganttSubField="assigneeId"
          presets={[
            { name: "Open tasks", config: { filters: { status: "todo" } } },
            { name: "Stuck", config: { filters: { status: "blocked" } } },
            { name: "By project", config: { view: "grid", groupBy: "projectId" } },
          ]}
        />
      )}
    </PageBody>
  );
}
