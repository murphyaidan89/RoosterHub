import { hubPhase, hubPriority, hubTaskStatus } from "@/integrations/monday/demo";
import type { MondayBoard, MondayItem } from "@/integrations/monday/types";
import type { Profile, Project, Task } from "@/lib/db/types";
import { OPTIONS, type Option, type OptionSet } from "@/lib/labels";

/**
 * Works out what a sync from Monday changes in the hub, without touching
 * anything. It runs for a whole board ("Sync from Monday", the daily
 * catch-up) or for the few items Monday just told the hub about (webhooks).
 * Monday wins on what it holds while the team works there; nothing in the
 * hub is ever deleted.
 *
 * Projects: a Monday item is the hub project with the same Monday ID, then
 * the one named in its "Hub ref" column, then the one with the same name.
 * Matching sets the project's Monday ID, so later syncs never duplicate.
 * A linked project takes Monday's name, stage, health and next milestone.
 *
 * Tasks: the project is the one named in the "Project" column or the item's
 * group. A task matches by Monday ID, then by title within that project.
 * Matched tasks take Monday's name, status, due date, owner, phase and
 * priority where Monday has them; new ones are added to the project.
 * Items whose project isn't in the hub are listed, not guessed.
 */
export type Change<T> = { id: string; name: string; patch: Partial<T>; changes: string[] };

export type SyncPlan = {
  linkProjects: { projectId: string; projectName: string; mondayId: string }[];
  linkTasks: { taskId: string; mondayId: string }[];
  updateProjects: Change<Project>[];
  updateTasks: Change<Task>[];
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

/** The team's own dropdown options (custom_options), so their labels map back too. */
export type ExtraOptions = Partial<Record<OptionSet, Option[]>>;

const norm = (value: string | null | undefined) => (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Monday shows dates as YYYY-MM-DD; keep only a clean ISO date. */
function isoDate(text: string | undefined): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text ?? "");
  return match ? match[1] : null;
}

/** A Monday label → the hub option with the same label (built-in or the team's own), or null. */
export function optionFromLabel(set: OptionSet, label: string | undefined, extra: ExtraOptions = {}): string | null {
  if (!label) return null;
  const all = [...(OPTIONS[set] as Option[]), ...(extra[set] ?? [])];
  return all.find((option) => norm(option.label) === norm(label) || norm(option.value) === norm(label))?.value ?? null;
}

/** Monday status label → hub task status: the team's own statuses first, then Monday's usual words. */
export function statusFromLabel(label: string | undefined, extra: ExtraOptions = {}): Task["status"] {
  return (optionFromLabel("taskStatus", label, extra) as Task["status"] | null) ?? hubTaskStatus(label);
}

function priorityFromLabel(label: string | undefined, extra: ExtraOptions): Task["priority"] | null {
  if (!label) return null;
  if (norm(label) === "medium") return "normal";
  return (optionFromLabel("priority", label, extra) as Task["priority"] | null) ?? hubPriority(label);
}

export function planSync(input: {
  boards: MondayBoard[];
  items: MondayItem[];
  projects: Project[];
  tasks: Task[];
  people: Pick<Profile, "id" | "fullName" | "role">[];
  extra?: ExtraOptions;
}): SyncPlan {
  const extra = input.extra ?? {};
  const plan: SyncPlan = { linkProjects: [], linkTasks: [], updateProjects: [], updateTasks: [], newTasks: [], unmatched: [] };
  const boardById = new Map(input.boards.map((board) => [board.id, board]));
  const byMondayId = new Map(input.projects.filter((row) => row.mondayId).map((row) => [row.mondayId!, row]));
  const byId = new Map(input.projects.map((row) => [row.id, row]));
  const byName = new Map(input.projects.map((row) => [norm(row.name), row]));
  const staff = new Map(input.people.filter((row) => row.role === "leadership" || row.role === "employee").map((row) => [norm(row.fullName), row.id]));
  const boardName = (item: MondayItem) => boardById.get(item.boardId)?.name ?? item.boardName ?? "";

  // Projects first, so tasks can use fresh links.
  const linkedProjects = new Set<string>();
  for (const item of input.items.filter((row) => boardById.get(row.boardId)?.kind === "projects")) {
    const project = byMondayId.get(item.id) ?? byId.get(item.columns["hub ref"] ?? "") ?? byName.get(norm(item.name));
    if (!project) {
      plan.unmatched.push({ board: boardName(item), item: item.name });
      continue;
    }
    if (project.mondayId !== item.id && !linkedProjects.has(project.id)) {
      plan.linkProjects.push({ projectId: project.id, projectName: project.name, mondayId: item.id });
      linkedProjects.add(project.id);
    }
    const patch: Partial<Project> = {};
    const changes: string[] = [];
    if (project.mondayId === item.id && item.name.trim() && item.name.trim() !== project.name) {
      patch.name = item.name.trim();
      changes.push("name");
    }
    const stage = optionFromLabel("projectStage", item.columns["stage"], extra) as Project["stage"] | null;
    if (stage && stage !== project.stage) {
      patch.stage = stage;
      changes.push("stage");
    }
    const health = optionFromLabel("health", item.columns["health"], extra) as Project["health"] | null;
    if (health && health !== project.health) {
      patch.health = health;
      changes.push("health");
    }
    const next = item.columns["next milestone"]?.trim();
    if (next && next !== project.nextMilestone) {
      patch.nextMilestone = next;
      changes.push("next milestone");
    }
    if (changes.length) plan.updateProjects.push({ id: project.id, name: project.name, patch, changes });
  }

  const tasksByMondayId = new Map(input.tasks.filter((row) => row.mondayId).map((row) => [row.mondayId!, row]));
  const claimed = new Set<string>();

  const taskChanges = (task: Task, item: MondayItem, byId: boolean): Change<Task> | null => {
    const patch: Partial<Task> = {};
    const changes: string[] = [];
    const set = <K extends keyof Task>(key: K, value: Task[K] | null | undefined, label: string) => {
      if (value === null || value === undefined || value === task[key]) return;
      patch[key] = value as Task[K];
      changes.push(label);
    };
    if (byId && item.name.trim()) set("title", item.name.trim(), "name");
    if (item.columns["status"] !== undefined) set("status", statusFromLabel(item.columns["status"], extra), "status");
    set("due", isoDate(item.columns["due"] ?? item.columns["date"] ?? item.columns["due date"]), "due date");
    set("assigneeId", staff.get(norm(item.columns["owner"] ?? item.columns["person"])), "owner");
    set("priority", priorityFromLabel(item.columns["priority"], extra), "priority");
    set("phase", optionFromLabel("phase", item.columns["phase"], extra) as Task["phase"] | null, "phase");
    return changes.length ? { id: task.id, name: task.title, patch, changes } : null;
  };

  for (const item of input.items.filter((row) => boardById.get(row.boardId)?.kind === "tasks")) {
    const known = tasksByMondayId.get(item.id);
    if (known) {
      claimed.add(known.id);
      const change = taskChanges(known, item, true);
      if (change) plan.updateTasks.push(change);
      continue;
    }
    const projectRef = item.columns["project"] ?? item.group ?? "";
    const project = byName.get(norm(projectRef)) ?? byId.get(projectRef) ?? byMondayId.get(projectRef);
    if (!project) {
      plan.unmatched.push({ board: boardName(item), item: item.name });
      continue;
    }
    const same = input.tasks.find((task) => task.projectId === project.id && !task.mondayId && !claimed.has(task.id) && norm(task.title) === norm(item.name));
    if (same) {
      claimed.add(same.id);
      plan.linkTasks.push({ taskId: same.id, mondayId: item.id });
      const change = taskChanges(same, item, false);
      if (change) plan.updateTasks.push(change);
      continue;
    }
    plan.newTasks.push({
      mondayId: item.id,
      projectId: project.id,
      title: item.name,
      status: statusFromLabel(item.columns["status"], extra),
      phase: (optionFromLabel("phase", item.columns["phase"], extra) as Task["phase"] | null) ?? hubPhase(item.columns["phase"]),
      priority: priorityFromLabel(item.columns["priority"], extra) ?? "normal",
      due: isoDate(item.columns["due"] ?? item.columns["date"] ?? item.columns["due date"]),
      assigneeId: staff.get(norm(item.columns["owner"] ?? item.columns["person"])) ?? null,
    });
  }

  return plan;
}

export function describePlan(plan: SyncPlan): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const parts = [
    plan.linkProjects.length && `${n(plan.linkProjects.length, "project", "projects")} linked`,
    plan.linkTasks.length && `${n(plan.linkTasks.length, "task", "tasks")} linked`,
    plan.updateProjects.length && `${n(plan.updateProjects.length, "project", "projects")} updated`,
    plan.updateTasks.length && `${n(plan.updateTasks.length, "task", "tasks")} updated`,
    plan.newTasks.length && `${n(plan.newTasks.length, "new task", "new tasks")} added`,
    plan.unmatched.length && `${n(plan.unmatched.length, "item", "items")} not matched to a hub project`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(", ")}.` : "Everything already matches Monday.";
}
