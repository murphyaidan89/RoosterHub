import { MONDAY_STATUS } from "@/integrations/monday/demo";
import type { MondayCellValue } from "@/integrations/monday/types";
import type { Project, Task } from "@/lib/db/types";
import { optionLabel } from "@/lib/labels";

/**
 * What the hub writes into Monday for a task or project, by column title.
 * The same columns as the Rooster boards (integrations/monday/demo.ts);
 * boards without a column simply skip it. Never money, rates or notes.
 */
export const TASK_FIELDS: (keyof Task)[] = ["title", "status", "due", "assigneeId", "phase", "priority"];
export const PROJECT_FIELDS: (keyof Project)[] = ["name", "stage", "health", "producerId", "startDate", "endDate", "nextMilestone"];

export function mondayTaskStatus(status: string): string {
  return MONDAY_STATUS[status as Task["status"]] ?? optionLabel("taskStatus", status);
}

export function taskValues(task: Task, people: Map<string, string>, projectName: string): Record<string, MondayCellValue | null> {
  return {
    status: mondayTaskStatus(task.status),
    owner: task.assigneeId ? (people.get(task.assigneeId) ?? null) : null,
    due: task.due,
    phase: optionLabel("phase", task.phase),
    priority: optionLabel("priority", task.priority),
    project: projectName,
  };
}

export function projectValues(project: Project, people: Map<string, string>): Record<string, MondayCellValue | null> {
  return {
    stage: optionLabel("projectStage", project.stage),
    health: project.health ? optionLabel("health", project.health) : null,
    producer: project.producerId ? (people.get(project.producerId) ?? null) : null,
    timeline: { from: project.startDate, to: project.endDate },
    "next milestone": project.nextMilestone,
  };
}

/** True when a change touches something Monday shows. */
export function touches<T>(fields: (keyof T)[], patch: Partial<T>): boolean {
  return fields.some((field) => field in patch);
}
