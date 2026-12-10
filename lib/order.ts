/**
 * "Closest date first" ordering for projects and tasks, used everywhere they
 * are listed (Aidan, 10/12/2026):
 *
 * 1. Open items with a date, earliest first. Anything overdue is earlier than
 *    today, so it naturally sits at the very top, most overdue first.
 * 2. Open items with no date yet.
 * 3. Finished items (done tasks; delivered or wrapped projects), most recent first.
 */
type Dated = { date: string | null | undefined; done: boolean };

export function compareNearest(a: Dated, b: Dated): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const left = a.date || null;
  const right = b.date || null;
  if (left === right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  // Finished work: newest first, so what was just done is nearest the top.
  return a.done ? right.localeCompare(left) : left.localeCompare(right);
}

export type TaskLike = { due?: string | null; start?: string | null; status?: string | null; title?: string };
export type ProjectLike = { endDate?: string | null; startDate?: string | null; stage?: string | null; name?: string };

/** Delivered work has nothing left to chase on its date, so it sinks with wrapped work. */
const FINISHED_PROJECT_STAGES = new Set(["delivered", "wrapped"]);

export const taskDate = (task: TaskLike) => task.due ?? task.start ?? null;
export const taskDone = (task: TaskLike) => task.status === "done";
/** A project's date is its delivery (end) date: the deadline everyone works to. */
export const projectDate = (project: ProjectLike) => project.endDate ?? project.startDate ?? null;
export const projectDone = (project: ProjectLike) => FINISHED_PROJECT_STAGES.has(project.stage ?? "");

export function sortTasks<T extends TaskLike>(tasks: readonly T[]): T[] {
  return [...tasks].sort(
    (a, b) =>
      compareNearest({ date: taskDate(a), done: taskDone(a) }, { date: taskDate(b), done: taskDone(b) }) ||
      (a.title ?? "").localeCompare(b.title ?? ""),
  );
}

export function sortProjects<T extends ProjectLike>(projects: readonly T[]): T[] {
  return [...projects].sort(
    (a, b) =>
      compareNearest({ date: projectDate(a), done: projectDone(a) }, { date: projectDate(b), done: projectDone(b) }) ||
      (a.name ?? "").localeCompare(b.name ?? ""),
  );
}

/** Settings the shared table uses to apply the same order to any table. */
export type NearestOrder = { dateKeys: string[]; doneKey?: string; doneValues?: string[]; tieKey?: string };

export const TASK_ORDER: NearestOrder = { dateKeys: ["due", "start"], doneKey: "status", doneValues: ["done"], tieKey: "title" };
export const PROJECT_ORDER: NearestOrder = { dateKeys: ["endDate", "startDate"], doneKey: "stage", doneValues: ["delivered", "wrapped"], tieKey: "name" };

export function sortByOrder<R extends Record<string, unknown>>(rows: readonly R[], order: NearestOrder): R[] {
  const dateOf = (row: R) => {
    for (const key of order.dateKeys) {
      const value = row[key];
      if (typeof value === "string" && value) return value;
    }
    return null;
  };
  const doneOf = (row: R) => Boolean(order.doneKey && order.doneValues?.includes(String(row[order.doneKey] ?? "")));
  return [...rows].sort(
    (a, b) =>
      compareNearest({ date: dateOf(a), done: doneOf(a) }, { date: dateOf(b), done: doneOf(b) }) ||
      (order.tieKey ? String(a[order.tieKey] ?? "").localeCompare(String(b[order.tieKey] ?? "")) : 0),
  );
}
