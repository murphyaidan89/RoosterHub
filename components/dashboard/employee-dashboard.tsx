import { formatDayDate, formatDate } from "@/lib/dates";
import type { EmployeeDashboard as Data } from "@/lib/dashboards/employee";
import type { TaskStatus } from "@/lib/data/types";
import { HEALTH_LABELS } from "@/lib/dashboards/shared";
import { HEALTH_TONE } from "./leadership-dashboard";
import { BarList, DashboardGrid, Empty, List, ListRow, Panel, Pill, StatRow, StatTile, type PillTone } from "./parts";
import { UpcomingShootsList } from "./upcoming-shoots";

const TASK_STATUS: Record<TaskStatus, { label: string; tone: PillTone }> = {
  todo: { label: "To do", tone: "muted" },
  in_progress: { label: "In progress", tone: "neutral" },
  blocked: { label: "Blocked", tone: "bad" },
  done: { label: "Done", tone: "good" },
};

/** Employee home: projects, statuses and my work. No money anywhere. */
export function EmployeeDashboard({ data }: { data: Data }) {
  const { kpis, projects, myTasks, inReview } = data;
  return (
    <div data-testid="employee-dashboard">
      <StatRow>
        <StatTile testId="kpi-active-projects" label="Active projects" value={kpis.activeProjects} hint="Across the studio" />
        <StatTile testId="kpi-my-projects" label="My projects" value={projects.mine.length} hint="Where you're the producer" />
        <StatTile
          testId="kpi-my-tasks"
          label="My open tasks"
          value={kpis.myOpenTasks}
          hint={kpis.myOverdueTasks ? `${kpis.myOverdueTasks} overdue` : "Nothing overdue"}
          tone={kpis.myOverdueTasks ? "bad" : "good"}
        />
        <StatTile testId="kpi-shoots" label="Shoots" value={kpis.shootsNext14} hint="In the next 14 days" />
      </StatRow>

      <DashboardGrid>
        <Panel className="lg:col-span-3" title="My tasks" description="Soonest first" href="/projects" testId="panel-my-tasks">
          {myTasks.length ? (
            <List>
              {myTasks.map((task) => (
                <ListRow
                  key={task.id}
                  testId="my-task"
                  title={task.title}
                  meta={task.projectName}
                  aside={
                    <>
                      <span className={task.overdue ? "text-xs font-medium text-destructive" : "text-xs text-muted-foreground"}>
                        {task.overdue ? `Overdue · ${formatDate(task.due)}` : `Due ${formatDayDate(task.due)}`}
                      </span>
                      <Pill tone={TASK_STATUS[task.status].tone}>{TASK_STATUS[task.status].label}</Pill>
                    </>
                  }
                />
              ))}
            </List>
          ) : (
            <Empty>All clear. Nothing assigned to you.</Empty>
          )}
        </Panel>

        <Panel className="lg:col-span-3" title="My projects" description="Where you're the producer" href="/projects" testId="panel-my-projects">
          {projects.mine.length ? (
            <List>
              {projects.mine.map((project) => (
                <ListRow
                  key={project.id}
                  title={project.name}
                  meta={`${project.templateLabel} · ends ${formatDate(project.endDate)}`}
                  aside={
                    <>
                      <Pill tone="neutral">{project.stageLabel}</Pill>
                      {project.health && <Pill tone={HEALTH_TONE[project.health]}>{HEALTH_LABELS[project.health]}</Pill>}
                    </>
                  }
                />
              ))}
            </List>
          ) : (
            <Empty>You aren&apos;t producing anything right now.</Empty>
          )}
        </Panel>

        <Panel className="lg:col-span-3" title="All projects by stage" description="The whole studio" href="/projects" testId="panel-stages">
          <BarList rows={projects.byStage.map((row) => ({ key: row.key, label: row.label, value: row.count }))} />
        </Panel>

        <Panel className="lg:col-span-3" title="Active projects by type" href="/projects" testId="panel-types">
          <BarList rows={projects.byTemplate.map((row) => ({ key: row.key, label: row.label, value: row.count }))} />
        </Panel>

        <Panel className="lg:col-span-3" title="Upcoming shoots" description="Next 14 days" href="/production" testId="panel-shoots">
          <UpcomingShootsList shoots={data.upcomingShoots} />
        </Panel>

        <Panel className="lg:col-span-3" title="Cuts in review" description="Waiting on us or the client" href="/reviews" testId="panel-reviews">
          {inReview.length ? (
            <List>
              {inReview.map((item) => (
                <ListRow
                  key={item.id}
                  title={item.title}
                  meta={`${item.projectName} · due ${formatDate(item.due)}`}
                  aside={
                    <Pill tone={item.status === "client_review" ? "neutral" : "warn"}>
                      {item.status === "client_review" ? "With client" : "Internal review"}
                    </Pill>
                  }
                />
              ))}
            </List>
          ) : (
            <Empty>Nothing in review.</Empty>
          )}
        </Panel>
      </DashboardGrid>
    </div>
  );
}
