import type { HubDataSource, Viewer } from "@/lib/data";
import type { DeliverableStatus, IsoDate, ProjectHealth, ProjectStage, Task } from "@/lib/data/types";
import {
  countByStage,
  countByTemplate,
  isActive,
  STAGE_LABELS,
  TEMPLATE_LABELS,
  upcomingShoots,
  type CountRow,
  type UpcomingShoot,
} from "./shared";

/**
 * Employee home. Built only from tables an employee may read, and the view
 * model has no money fields at all, so there is nothing to leak.
 */
export type EmployeeDashboard = {
  today: IsoDate;
  kpis: { activeProjects: number; myOpenTasks: number; myOverdueTasks: number; shootsNext14: number };
  projects: {
    byStage: CountRow[];
    byTemplate: CountRow[];
    mine: {
      id: string;
      name: string;
      clientName: string;
      stage: ProjectStage;
      stageLabel: string;
      templateLabel: string;
      health: ProjectHealth | null;
      endDate: IsoDate;
    }[];
  };
  myTasks: (Pick<Task, "id" | "title" | "status" | "priority"> & { due: IsoDate } & { projectName: string; overdue: boolean })[];
  upcomingShoots: UpcomingShoot[];
  inReview: { id: string; title: string; projectName: string; status: DeliverableStatus; due: IsoDate }[];
};

export async function getEmployeeDashboard(source: HubDataSource, viewer: Viewer): Promise<EmployeeDashboard> {
  const today = source.today();
  const [clients, projects, tasks, shootDays, bookings, deliverables] = await Promise.all([
    source.clients(viewer),
    source.projects(viewer),
    source.tasks(viewer),
    source.shootDays(viewer),
    source.crewBookings(viewer),
    source.deliverables(viewer),
  ]);

  const clientName = new Map(clients.map((client) => [client.id, client.name]));
  const projectName = new Map(projects.map((project) => [project.id, project.name]));
  const active = projects.filter(isActive);
  const myTasks = tasks
    .filter((task): task is typeof task & { due: string } => task.assigneeId === viewer.id && task.status !== "done" && Boolean(task.due))
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((task) => ({
      id: task.id,
      title: task.title,
      due: task.due,
      status: task.status,
      priority: task.priority,
      projectName: projectName.get(task.projectId) ?? "",
      overdue: task.due < today,
    }));
  const shoots = upcomingShoots(shootDays, projects, bookings, today, 14);

  return {
    today,
    kpis: {
      activeProjects: active.length,
      myOpenTasks: myTasks.length,
      myOverdueTasks: myTasks.filter((task) => task.overdue).length,
      shootsNext14: shoots.length,
    },
    projects: {
      byStage: countByStage(projects),
      byTemplate: countByTemplate(active),
      mine: projects
        .filter((project) => project.producerId === viewer.id && project.stage !== "wrapped")
        .sort((a, b) => a.endDate.localeCompare(b.endDate))
        .map((project) => ({
          id: project.id,
          name: project.name,
          clientName: clientName.get(project.clientId) ?? "",
          stage: project.stage,
          stageLabel: STAGE_LABELS[project.stage],
          templateLabel: TEMPLATE_LABELS[project.template],
          health: project.health,
          endDate: project.endDate,
        })),
    },
    myTasks,
    upcomingShoots: shoots,
    inReview: deliverables
      .filter((deliverable) => deliverable.status === "internal_review" || deliverable.status === "client_review")
      .sort((a, b) => a.due.localeCompare(b.due))
      .map((deliverable) => ({
        id: deliverable.id,
        title: deliverable.title,
        projectName: projectName.get(deliverable.projectId) ?? "",
        status: deliverable.status,
        due: deliverable.due,
      })),
  };
}
