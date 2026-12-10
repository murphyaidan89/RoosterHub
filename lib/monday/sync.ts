import { hubPhase, hubPriority, hubTaskStatus } from "@/integrations/monday/demo";
import type { MondayBoard, MondayItem } from "@/integrations/monday/types";
import type { Profile, Project, Task } from "@/lib/db/types";

/**
 * Works out what "Sync from Monday" changes in the hub, without touching
 * anything: Monday is still where the team works during the move, so Monday
 * wins on task status, and nothing in the hub is ever deleted.
 *
 * Projects: a Monday item is the hub project with the same Monday ID, then
 * the one named in its "Hub ref" column, then the one with the same name.
 * Matching sets the project's Monday ID, so later syncs never duplicate.
 *
 * Tasks: the project is the one named in the "Project" column or the item's
 * group. A task matches by Monday ID, then by title within that project.
 * Matched tasks take Monday's status; new ones are added to the project.
 * Items whose project isn't in the hub are listed, not guessed.
 */
export type SyncPlan = {
  linkProjects: { projectId: string; projectName: string; mondayId: string }[];
  linkTasks: { taskId: string; mondayId: string }[];
  updateTasks: { taskId: string; title: string; from: Task["status"]; to: Task["status"] }[];
  newTasks: {
    mondayId: string;
    projectId: string;
    title: string;
    status: Task["status"];
    phase: Task["phase"];
    priority: Task["priority"];
    due: string | null;
    assigneeId: string | null;
  }[];
  unmatched: { board: string; item: string }[];
};

const norm = (value: string | null | undefined) => (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Monday shows dates as YYYY-MM-DD; keep only a clean ISO date. */
function isoDate(text: string | undefined): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text ?? "");
  return match ? match[1] : null;
}

export function planSync(input: {
  boards: MondayBoard[];
  items: MondayItem[];
  projects: Project[];
  tasks: Task[];
  people: Pick<Profile, "id" | "fullName" | "role">[];
}): SyncPlan {
  const plan: SyncPlan = { linkProjects: [], linkTasks: [], updateTasks: [], newTasks: [], unmatched: [] };
  const boardById = new Map(input.boards.map((board) => [board.id, board]));
  const byMondayId = new Map(input.projects.filter((row) => row.mondayId).map((row) => [row.mondayId!, row]));
  const byId = new Map(input.projects.map((row) => [row.id, row]));
  const byName = new Map(input.projects.map((row) => [norm(row.name), row]));
  const staff = new Map(input.people.filter((row) => row.role === "leadership" || row.role === "employee").map((row) => [norm(row.fullName), row.id]));

  // Projects first, so tasks can use fresh links.
  const projectOfItem = new Map<string, Project>();
  const linkedProjects = new Set<string>();
  for (const item of input.items.filter((row) => boardById.get(row.boardId)?.kind === "projects")) {
    const project = byMondayId.get(item.id) ?? byId.get(item.columns["hub ref"] ?? "") ?? byName.get(norm(item.name));
    if (!project) {
      plan.unmatched.push({ board: boardById.get(item.boardId)?.name ?? "", item: item.name });
      continue;
    }
    projectOfItem.set(item.id, project);
    if (project.mondayId !== item.id && !linkedProjects.has(project.id)) {
      plan.linkProjects.push({ projectId: project.id, projectName: project.name, mondayId: item.id });
      linkedProjects.add(project.id);
    }
  }

  const tasksByMondayId = new Map(input.tasks.filter((row) => row.mondayId).map((row) => [row.mondayId!, row]));
  const claimed = new Set<string>();
  for (const item of input.items.filter((row) => boardById.get(row.boardId)?.kind === "tasks")) {
    const status = hubTaskStatus(item.columns["status"]);
    const known = tasksByMondayId.get(item.id);
    if (known) {
      claimed.add(known.id);
      if (known.status !== status) plan.updateTasks.push({ taskId: known.id, title: known.title, from: known.status, to: status });
      continue;
    }
    const projectRef = item.columns["project"] ?? item.group ?? "";
    const project = byName.get(norm(projectRef)) ?? byId.get(projectRef) ?? byMondayId.get(projectRef);
    if (!project) {
      plan.unmatched.push({ board: boardById.get(item.boardId)?.name ?? "", item: item.name });
      continue;
    }
    const same = input.tasks.find((task) => task.projectId === project.id && !task.mondayId && !claimed.has(task.id) && norm(task.title) === norm(item.name));
    if (same) {
      claimed.add(same.id);
      plan.linkTasks.push({ taskId: same.id, mondayId: item.id });
      if (same.status !== status) plan.updateTasks.push({ taskId: same.id, title: same.title, from: same.status, to: status });
      continue;
    }
    plan.newTasks.push({
      mondayId: item.id,
      projectId: project.id,
      title: item.name,
      status,
      phase: hubPhase(item.columns["phase"]),
      priority: hubPriority(item.columns["priority"]),
      due: isoDate(item.columns["due"] ?? item.columns["date"] ?? item.columns["due date"]),
      assigneeId: staff.get(norm(item.columns["owner"] ?? item.columns["person"])) ?? null,
    });
  }

  return plan;
}

export function describePlan(plan: SyncPlan): string {
  const parts = [
    plan.linkProjects.length && `${plan.linkProjects.length} project${plan.linkProjects.length === 1 ? "" : "s"} linked`,
    plan.linkTasks.length && `${plan.linkTasks.length} task${plan.linkTasks.length === 1 ? "" : "s"} linked`,
    plan.updateTasks.length && `${plan.updateTasks.length} status${plan.updateTasks.length === 1 ? "" : "es"} updated`,
    plan.newTasks.length && `${plan.newTasks.length} new task${plan.newTasks.length === 1 ? "" : "s"} added`,
    plan.unmatched.length && `${plan.unmatched.length} item${plan.unmatched.length === 1 ? "" : "s"} not matched to a hub project`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(", ")}.` : "Everything already matches Monday.";
}
