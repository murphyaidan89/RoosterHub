import type { SeedData } from "@/lib/db/seed";
import type { Project, Task } from "@/lib/db/types";
import { optionLabel } from "@/lib/labels";
import type { MondayBoardSpec } from "./types";

/**
 * The demo boards for Monday.com, built from the hub's own starting records
 * so the two tell the same story: the same projects, producers and tasks,
 * written the way a team would have them on Monday.
 *
 * Two differences are on purpose, so "Sync from Monday" has something to
 * show: one task has moved on in Monday, and two tasks exist only in Monday.
 */
export const MONDAY_PROJECTS_BOARD = "Rooster · Projects";
export const MONDAY_TASKS_BOARD = "Rooster · Tasks";

/** Hub task status → the labels a Monday status column uses out of the box. */
export const MONDAY_STATUS: Record<Task["status"], string> = {
  todo: "Not started",
  in_progress: "Working on it",
  blocked: "Stuck",
  done: "Done",
};

/** A Monday status label → hub task status. Anything unknown counts as to do. */
export function hubTaskStatus(label: string | undefined | null): Task["status"] {
  const value = (label ?? "").trim().toLowerCase();
  if (["done", "complete", "completed", "finished"].includes(value)) return "done";
  if (["stuck", "blocked", "on hold"].includes(value)) return "blocked";
  if (["working on it", "in progress", "doing", "in review"].includes(value)) return "in_progress";
  return "todo";
}

/** Monday priority label → hub priority. */
export function hubPriority(label: string | undefined | null): Task["priority"] {
  const value = (label ?? "").trim().toLowerCase();
  if (value === "high" || value === "critical") return "high";
  if (value === "low") return "low";
  return "normal";
}

/** Monday phase text → hub phase, matching the hub's own labels. */
export function hubPhase(label: string | undefined | null): Task["phase"] {
  const value = (label ?? "").trim().toLowerCase();
  if (value.startsWith("post")) return "post";
  if (value.startsWith("deliver")) return "delivery";
  if (value === "production" || value === "shoot") return "production";
  return "pre_production";
}

const PROJECT_GROUPS: { title: string; stages: Project["stage"][] }[] = [
  { title: "In production", stages: ["pre_production", "shoot_week", "post"] },
  { title: "Selling", stages: ["lead", "estimate_sent"] },
  { title: "Done", stages: ["delivered", "wrapped"] },
];

/** The task in Monday that is a step ahead of the hub, and the Monday-only tasks. */
const MOVED_ON_IN_MONDAY = { taskId: "t-6", status: "Working on it" };
const MONDAY_ONLY_TASKS = [
  { projectId: "pr-kil-summer", name: "Order branded tee markers for the shoot", status: "Not started", phase: "Production", dueOffsetFromProjectStart: 22, priority: "Medium" },
  { projectId: "pr-leinster", name: "Confirm finish-line camera position with the organisers", status: "Working on it", phase: "Pre-production", dueOffsetFromProjectStart: 15, priority: "High" },
];

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function buildMondayDemo(seed: Pick<SeedData, "projects" | "tasks" | "clients" | "profiles">): MondayBoardSpec[] {
  const clientName = new Map(seed.clients.map((row) => [row.id, row.name]));
  const personName = new Map(seed.profiles.map((row) => [row.id, row.fullName]));
  const projectName = new Map(seed.projects.map((row) => [row.id, row.name]));

  const projects: MondayBoardSpec = {
    name: MONDAY_PROJECTS_BOARD,
    description: "Demo projects to match Rooster Hub. The hub reads this board and links each item to its project.",
    kind: "projects",
    columns: [
      { key: "stage", title: "Stage", type: "status" },
      { key: "health", title: "Health", type: "status" },
      { key: "client", title: "Client", type: "text" },
      { key: "producer", title: "Producer", type: "text" },
      { key: "timeline", title: "Timeline", type: "timeline" },
      { key: "next", title: "Next milestone", type: "text" },
      { key: "hub_ref", title: "Hub ref", type: "text" },
    ],
    groups: PROJECT_GROUPS.map((group) => ({
      title: group.title,
      items: seed.projects
        .filter((project) => group.stages.includes(project.stage))
        .map((project) => ({
          name: project.name,
          values: {
            stage: optionLabel("projectStage", project.stage),
            health: project.health ? optionLabel("health", project.health) : null,
            client: clientName.get(project.clientId) ?? "",
            producer: personName.get(project.producerId ?? "") ?? "",
            timeline: { from: project.startDate, to: project.endDate },
            next: project.nextMilestone,
            hub_ref: project.id,
          },
        })),
    })),
  };

  const active = seed.projects.filter((project) => project.stage !== "wrapped");
  const tasks: MondayBoardSpec = {
    name: MONDAY_TASKS_BOARD,
    description: "Demo tasks to match Rooster Hub, one group per project. \"Sync from Monday\" in the hub brings changes across.",
    kind: "tasks",
    columns: [
      { key: "status", title: "Status", type: "status" },
      { key: "owner", title: "Owner", type: "text" },
      { key: "due", title: "Due", type: "date" },
      { key: "phase", title: "Phase", type: "text" },
      { key: "priority", title: "Priority", type: "status" },
      { key: "project", title: "Project", type: "text" },
    ],
    groups: active
      .map((project) => {
        const fromHub = seed.tasks
          .filter((task) => task.projectId === project.id)
          .map((task) => ({
            name: task.title,
            values: {
              // A team's own statuses (added from any dropdown) go across under their own label.
              status: task.id === MOVED_ON_IN_MONDAY.taskId ? MOVED_ON_IN_MONDAY.status : (MONDAY_STATUS[task.status] ?? optionLabel("taskStatus", task.status)),
              owner: personName.get(task.assigneeId ?? "") ?? "",
              due: task.due,
              phase: optionLabel("phase", task.phase),
              priority: task.priority === "normal" ? "Medium" : task.priority === "high" ? "High" : "Low",
              project: projectName.get(task.projectId) ?? "",
            },
          }));
        const onlyInMonday = MONDAY_ONLY_TASKS.filter((task) => task.projectId === project.id).map((task) => ({
          name: task.name,
          values: {
            status: task.status,
            owner: personName.get(project.producerId ?? "") ?? "",
            due: addDays(project.startDate, task.dueOffsetFromProjectStart),
            phase: task.phase,
            priority: task.priority,
            project: project.name,
          },
        }));
        return { title: project.name, items: [...fromHub, ...onlyInMonday] };
      })
      .filter((group) => group.items.length > 0),
  };

  return [projects, tasks];
}
