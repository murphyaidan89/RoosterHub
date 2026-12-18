import { format } from "date-fns";

import { inDublin } from "@/lib/dates";
import type { HubStore } from "@/lib/db/store";
import type { Assignment, Leave, Profile } from "@/lib/db/types";
import { sortProjects, sortTasks } from "@/lib/order";
import { weekDays } from "@/lib/resourcing";
import type { HubDataSource } from "./source";
import type { StaffCapacity } from "./types";

/**
 * The dashboards' read methods on top of the hub store. Scoping is done by
 * the store (row-level security or its TypeScript twin), never here.
 */
export function createStoreSource(store: HubStore, now: () => Date = () => new Date()): HubDataSource {
  return {
    today: () => format(inDublin(now()), "yyyy-MM-dd"),
    clients: (viewer) => store.list(viewer, "clients"),
    // Archived projects stay out of dashboards and portals.
    projects: async (viewer) => sortProjects((await store.list(viewer, "projects")).filter((row) => !row.archivedAt)),
    projectFinancials: (viewer) => store.list(viewer, "projectFinancials"),
    tasks: async (viewer) => sortTasks(await store.list(viewer, "tasks")),
    shootDays: (viewer) => store.list(viewer, "shootDays"),
    crew: (viewer) => store.list(viewer, "crew"),
    crewBookings: async (viewer) => {
      const bookings = await store.list(viewer, "crewBookings");
      if (viewer.role !== "freelance") return bookings;
      // A freelancer's own jobs; co-crew bookings are only for call sheets.
      const crew = await store.list(viewer, "crew");
      const own = crew.find((member) => member.userId === viewer.id)?.id;
      return bookings.filter((booking) => booking.crewId === own);
    },
    deliverables: (viewer) => store.list(viewer, "deliverables"),
    invoices: (viewer) => store.list(viewer, "invoices"),
    freelancerInvoices: (viewer) => store.list(viewer, "freelancerInvoices"),
    clientFeedback: (viewer) => store.list(viewer, "clientFeedback"),
    leads: (viewer) => store.list(viewer, "leads"),
    async staffCapacity(viewer) {
      if (viewer.role !== "leadership") return [];
      const [profiles, assignments, leave] = await Promise.all([
        store.list(viewer, "profiles"),
        store.list(viewer, "assignments"),
        store.list(viewer, "leave"),
      ]);
      return staffCapacityThisWeek(profiles, assignments, leave, now());
    },
    async agentRuns(viewer) {
      const runs = await store.list(viewer, "agentRuns");
      return runs.map((run) => ({ ...run, agent: run.agentName }));
    },
    async agentBudgets(viewer) {
      const settings = await store.list(viewer, "agentSettings");
      const runs = await store.list(viewer, "agentRuns");
      const names = new Map(runs.map((run) => [run.agent, run.agentName]));
      const { AGENTS } = await import("@/agents");
      return settings.map((setting) => ({
        agent: names.get(setting.agent) ?? AGENTS.find((agent) => agent.id === setting.agent)?.name ?? setting.agent,
        monthlyBudget: setting.monthlyBudget,
      }));
    },
  };
}

/** Hours booked this week per staff member, from the resource planner and leave. */
export function staffCapacityThisWeek(profiles: Profile[], assignments: Assignment[], leave: Leave[], now: Date): StaffCapacity[] {
  const days = weekDays(now);
  return profiles
    .filter((profile) => profile.role === "leadership" || profile.role === "employee")
    .filter((profile) => profile.active)
    .map((profile) => {
      const leaveDays = days.filter((d) => leave.some((l) => l.userId === profile.id && l.status === "approved" && l.start <= d && l.end >= d)).length;
      const capacityHours = Math.max(0, profile.weeklyHours - (profile.weeklyHours / 5) * leaveDays);
      const bookedHours = days.reduce(
        (sum, d) =>
          sum +
          assignments
            .filter((a) => a.kind === "staff" && a.personId === profile.id && a.start <= d && a.end >= d)
            .reduce((inner, a) => inner + a.hoursPerDay, 0),
        0,
      );
      return { userId: profile.id, name: profile.fullName, role: profile.title ?? "", capacityHours, bookedHours };
    });
}
