import { hubPhase, hubPriority, hubTaskStatus } from "@/integrations/monday/demo";
import type { MondayBoard, MondayItem } from "@/integrations/monday/types";
import type { Profile, Project, Task } from "@/lib/db/types";
import { OPTIONS, type Option, type OptionSet } from "@/lib/labels";

/**
 * Works out what a sync from Monday changes in the hub, without touching
 * anything. It runs for every board ("Sync from Monday", the daily catch-up)
 * or for the few items Monday just told the hub about (webhooks). Monday wins
 * on what it holds; nothing in the hub is ever deleted.
 *
 * Every board comes in, whatever it's called (see boardKind):
 * - "projects" boards (name has project, job, production or shoots): each
 *   item is a project; its subitems are the project's tasks.
 * - "tasks" boards (name has task or to-do): each item is a task on the
 *   project named in its Project column, or its group.
 * - any other board is one project, named after the board; its items are
 *   the tasks and their subitems are subtasks.
 *
 * Columns are read by title first (Status, Owner, Due, Timeline, Client…)
 * and otherwise by type (the first status, people, date or timeline column),
 * so boards set up any way still map. Matching is by Monday ID, then by
 * name, and the Monday ID is stored, so syncing again never duplicates.
 */
export type Change<T> = { id: string; name: string; patch: Partial<T>; changes: string[] };

/** A project to add: `key` is its Monday ID (an item id, or board:<id> for a whole board). */
export type NewProject = {
  key: string;
  name: string;
  clientName: string | null;
  producerId: string | null;
  stage: Project["stage"];
  health: Project["health"];
  startDate: string;
  endDate: string;
  nextMilestone: string;
};

export type NewTask = {
  mondayId: string;
  /** An existing project's id, or the key of a project added in the same sync. */
  projectId: string | null;
  projectKey: string | null;
  /** The parent task's Monday ID, for subitems. */
  parentMondayId: string | null;
  title: string;
  status: Task["status"];
  phase: Task["phase"];
  priority: Task["priority"];
  start: string | null;
  due: string | null;
  assigneeId: string | null;
};

export type SyncPlan = {
  newProjects: NewProject[];
  linkProjects: { projectId: string; projectName: string; mondayId: string }[];
  linkTasks: { taskId: string; mondayId: string }[];
  updateProjects: Change<Project>[];
  updateTasks: Change<Task>[];
  newTasks: NewTask[];
  unmatched: { board: string; item: string }[];
};

/** The team's own dropdown options (custom_options), so their labels map back too. */
export type ExtraOptions = Partial<Record<OptionSet, Option[]>>;

const norm = (value: string | null | undefined) => (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export const boardProjectKey = (boardId: string) => `board:${boardId}`;

/** Monday shows dates as YYYY-MM-DD (sometimes with a time); keep only a clean ISO date. */
function isoDate(text: string | undefined): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec((text ?? "").trim());
  return match ? match[1] : null;
}

/** A timeline cell reads "2026-12-01 - 2026-12-20". */
function timeline(text: string | undefined): { from: string; to: string } | null {
  const dates = (text ?? "").match(/\d{4}-\d{2}-\d{2}/g);
  if (!dates?.length) return null;
  return { from: dates[0], to: dates[dates.length - 1] };
}

/** The first cell whose title is one of `titles`, else the first non-empty cell of one of `types`. */
export function cell(item: MondayItem, titles: string[], types: string[] = []): string | undefined {
  for (const title of titles) if (item.columns[title]) return item.columns[title];
  if (!types.length || !item.types) return undefined;
  for (const [title, type] of Object.entries(item.types)) if (types.includes(type) && item.columns[title]) return item.columns[title];
  return undefined;
}

const TIMELINE = ["timeline", "dates"];
const read = {
  status: (item: MondayItem) => cell(item, ["status"], ["status"]),
  stage: (item: MondayItem) => cell(item, ["stage", "status", "phase"]),
  health: (item: MondayItem) => cell(item, ["health", "rag"]),
  owner: (item: MondayItem) => cell(item, ["owner", "person", "assignee", "assigned to", "people"], ["people"])?.split(",")[0],
  producer: (item: MondayItem) => cell(item, ["producer", "project lead", "lead", "owner", "person", "people"], ["people"])?.split(",")[0],
  due: (item: MondayItem) => isoDate(cell(item, ["due", "due date", "deadline", "date"], ["date"])) ?? timeline(cell(item, TIMELINE, ["timeline"]))?.to ?? null,
  start: (item: MondayItem) => timeline(cell(item, TIMELINE, ["timeline"]))?.from ?? null,
  priority: (item: MondayItem) => cell(item, ["priority"]),
  phase: (item: MondayItem) => cell(item, ["phase"]),
  project: (item: MondayItem) => cell(item, ["project"]),
  client: (item: MondayItem) => cell(item, ["client", "company", "customer", "account", "brand"])?.split(",")[0]?.trim() || null,
  next: (item: MondayItem) => cell(item, ["next milestone", "next step"])?.trim(),
};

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

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Where a task goes: an existing project, or one added in the same sync. */
type Target = { projectId: string; projectKey: null } | { projectId: null; projectKey: string };

export function planSync(input: {
  boards: MondayBoard[];
  items: MondayItem[];
  projects: Project[];
  tasks: Task[];
  people: Pick<Profile, "id" | "fullName" | "role">[];
  extra?: ExtraOptions;
  today?: string;
}): SyncPlan {
  const extra = input.extra ?? {};
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const plan: SyncPlan = { newProjects: [], linkProjects: [], linkTasks: [], updateProjects: [], updateTasks: [], newTasks: [], unmatched: [] };
  const boardById = new Map(input.boards.map((board) => [board.id, board]));
  const kindOf = (item: MondayItem) => boardById.get(item.boardId)?.kind ?? "other";
  const boardName = (item: MondayItem) => boardById.get(item.boardId)?.name ?? item.boardName ?? "";

  const projectByMondayId = new Map(input.projects.filter((row) => row.mondayId).map((row) => [row.mondayId!, row]));
  const projectById = new Map(input.projects.map((row) => [row.id, row]));
  const projectByName = new Map(input.projects.map((row) => [norm(row.name), row]));
  const staff = new Map(input.people.filter((row) => row.role === "leadership" || row.role === "employee").map((row) => [norm(row.fullName), row.id]));
  const person = (name: string | undefined) => (name ? (staff.get(norm(name)) ?? null) : null);
  const targets = new Map<string, Target>(); // Monday ID (item or board:<id>) → where its tasks go

  const projectChanges = (project: Project, item: MondayItem | null, name: string, byId: boolean) => {
    const patch: Partial<Project> = {};
    const changes: string[] = [];
    if (byId && name.trim() && name.trim() !== project.name) {
      patch.name = name.trim();
      changes.push("name");
    }
    if (item) {
      const stage = optionFromLabel("projectStage", read.stage(item), extra) as Project["stage"] | null;
      if (stage && stage !== project.stage) {
        patch.stage = stage;
        changes.push("stage");
      }
      const health = optionFromLabel("health", read.health(item), extra) as Project["health"] | null;
      if (health && health !== project.health) {
        patch.health = health;
        changes.push("health");
      }
      const next = read.next(item);
      if (next && next !== project.nextMilestone) {
        patch.nextMilestone = next;
        changes.push("next milestone");
      }
    }
    if (changes.length) plan.updateProjects.push({ id: project.id, name: project.name, patch, changes });
  };

  /** Finds or plans the hub project for a Monday ID; `item` is null for a whole board. */
  const resolveProject = (key: string, name: string, item: MondayItem | null, hubRef: string | undefined, children: MondayItem[]): Target => {
    const known = targets.get(key);
    if (known) return known;
    const existing = projectByMondayId.get(key) ?? (hubRef ? projectById.get(hubRef) : undefined) ?? projectByName.get(norm(name));
    let target: Target;
    if (existing) {
      if (existing.mondayId !== key && !plan.linkProjects.some((link) => link.projectId === existing.id)) {
        plan.linkProjects.push({ projectId: existing.id, projectName: existing.name, mondayId: key });
      }
      projectChanges(existing, item, name, existing.mondayId === key);
      target = { projectId: existing.id, projectKey: null };
    } else {
      const ends = children.map((row) => read.due(row)).filter((date): date is string => Boolean(date)).sort();
      const starts = children.map((row) => read.start(row) ?? read.due(row)).filter((date): date is string => Boolean(date)).sort();
      const own = item ? timeline(cell(item, TIMELINE, ["timeline"])) : null;
      const start = own?.from ?? starts[0] ?? today;
      const end = own?.to ?? ends[ends.length - 1] ?? addDays(start, 30);
      plan.newProjects.push({
        key,
        name: name.trim() || "Untitled Monday project",
        clientName: item ? read.client(item) : (children.map((row) => read.client(row)).find(Boolean) ?? null),
        producerId: item ? person(read.producer(item)) : null,
        stage: (item ? (optionFromLabel("projectStage", read.stage(item), extra) as Project["stage"] | null) : null) ?? "pre_production",
        health: (item ? (optionFromLabel("health", read.health(item), extra) as Project["health"] | null) : null) ?? "on_track",
        startDate: start,
        endDate: end < start ? start : end,
        nextMilestone: (item && read.next(item)) || "Brought across from Monday.com",
      });
      target = { projectId: null, projectKey: key };
    }
    targets.set(key, target);
    return target;
  };

  // Projects first, so tasks can use them.
  for (const item of input.items.filter((row) => !row.parentId && kindOf(row) === "projects")) {
    resolveProject(item.id, item.name, item, item.columns["hub ref"], input.items.filter((row) => row.parentId === item.id));
  }
  for (const board of input.boards.filter((row) => row.kind === "project")) {
    const items = input.items.filter((row) => row.boardId === board.id);
    if (items.length === 0 && !projectByMondayId.has(boardProjectKey(board.id))) continue; // an empty board isn't a project yet
    resolveProject(boardProjectKey(board.id), board.name, null, undefined, items);
  }

  // Tasks.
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
    const status = read.status(item);
    if (status !== undefined) set("status", statusFromLabel(status, extra), "status");
    set("due", read.due(item), "due date");
    set("assigneeId", person(read.owner(item)), "owner");
    set("priority", priorityFromLabel(read.priority(item), extra), "priority");
    set("phase", optionFromLabel("phase", read.phase(item), extra) as Task["phase"] | null, "phase");
    return changes.length ? { id: task.id, name: task.title, patch, changes } : null;
  };

  const projectForTask = (item: MondayItem): Target | null => {
    const kind = kindOf(item);
    if (kind === "project") return resolveProject(boardProjectKey(item.boardId), boardName(item), null, undefined, [item]);
    if (kind === "projects") {
      // A subitem of a project item.
      const known = targets.get(item.parentId ?? "");
      if (known) return known;
      const existing = projectByMondayId.get(item.parentId ?? "");
      return existing ? { projectId: existing.id, projectKey: null } : null;
    }
    // A task board: a subitem goes with its parent task; otherwise the Project column or the group.
    if (item.parentId) {
      const parent = tasksByMondayId.get(item.parentId);
      if (parent) return { projectId: parent.projectId, projectKey: null };
      const planned = plan.newTasks.find((row) => row.mondayId === item.parentId);
      if (planned) return planned.projectId ? { projectId: planned.projectId, projectKey: null } : { projectId: null, projectKey: planned.projectKey! };
    }
    const ref = read.project(item) ?? item.group ?? "";
    const project = projectByName.get(norm(ref)) ?? projectById.get(ref) ?? projectByMondayId.get(ref);
    return project ? { projectId: project.id, projectKey: null } : null;
  };

  for (const item of input.items) {
    const kind = kindOf(item);
    if (kind === "other" || (kind === "projects" && !item.parentId)) continue;
    const known = tasksByMondayId.get(item.id);
    if (known) {
      claimed.add(known.id);
      const change = taskChanges(known, item, true);
      if (change) plan.updateTasks.push(change);
      continue;
    }
    if (plan.newTasks.some((row) => row.mondayId === item.id)) continue;
    const target = projectForTask(item);
    if (!target) {
      plan.unmatched.push({ board: boardName(item), item: item.name });
      continue;
    }
    if (target.projectId) {
      const same = input.tasks.find((task) => task.projectId === target.projectId && !task.mondayId && !claimed.has(task.id) && norm(task.title) === norm(item.name));
      if (same) {
        claimed.add(same.id);
        plan.linkTasks.push({ taskId: same.id, mondayId: item.id });
        const change = taskChanges(same, item, false);
        if (change) plan.updateTasks.push(change);
        continue;
      }
    }
    plan.newTasks.push({
      mondayId: item.id,
      projectId: target.projectId,
      projectKey: target.projectKey,
      // A subitem under a task (task boards and one-project boards) becomes a subtask.
      parentMondayId: item.parentId && kind !== "projects" ? item.parentId : null,
      title: item.name,
      status: statusFromLabel(read.status(item), extra),
      phase: (optionFromLabel("phase", read.phase(item), extra) as Task["phase"] | null) ?? hubPhase(read.phase(item)),
      priority: priorityFromLabel(read.priority(item), extra) ?? "normal",
      start: read.start(item),
      due: read.due(item),
      assigneeId: person(read.owner(item)),
    });
  }

  return plan;
}

export function describePlan(plan: SyncPlan): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const parts = [
    plan.newProjects.length && `${n(plan.newProjects.length, "new project", "new projects")} added`,
    plan.linkProjects.length && `${n(plan.linkProjects.length, "project", "projects")} linked`,
    plan.linkTasks.length && `${n(plan.linkTasks.length, "task", "tasks")} linked`,
    plan.updateProjects.length && `${n(plan.updateProjects.length, "project", "projects")} updated`,
    plan.updateTasks.length && `${n(plan.updateTasks.length, "task", "tasks")} updated`,
    plan.newTasks.length && `${n(plan.newTasks.length, "new task", "new tasks")} added`,
    plan.unmatched.length && `${n(plan.unmatched.length, "item", "items")} not matched to a hub project`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(", ")}.` : "Everything already matches Monday.";
}
