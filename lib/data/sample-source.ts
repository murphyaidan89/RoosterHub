import { buildSampleData, type SampleData } from "./sample-data";
import type { HubDataSource, Viewer } from "./source";

/**
 * Serves the fictional sample data with the same scoping rules RLS will apply
 * in M1 (CLAUDE.md rule 1 and docs/roles-permissions.md). The rules are
 * written once here, per table, so the dashboards can't get them wrong.
 */
export function createSampleSource(now: () => Date = () => new Date()): HubDataSource {
  const data = (): SampleData => buildSampleData(now());

  const isLeadership = (viewer: Viewer) => viewer.role === "leadership";
  const isStaff = (viewer: Viewer) => viewer.role === "leadership" || viewer.role === "employee";
  const leadershipOnly =
    <T>(pick: (all: SampleData) => T[]) =>
    async (viewer: Viewer): Promise<T[]> =>
      isLeadership(viewer) ? pick(data()) : [];

  /** The client company a client login belongs to, if any. */
  const clientIdOf = (all: SampleData, viewer: Viewer) =>
    viewer.role === "client" ? all.clientContacts.find((contact) => contact.userId === viewer.id)?.clientId : undefined;

  /** The crew record of a freelancer login, if any. */
  const crewIdOf = (all: SampleData, viewer: Viewer) =>
    viewer.role === "freelance" ? all.crew.find((member) => member.userId === viewer.id)?.id : undefined;

  /** Bookings a freelancer can see: their own, not released. */
  const ownBookings = (all: SampleData, viewer: Viewer) => {
    const crewId = crewIdOf(all, viewer);
    return crewId ? all.crewBookings.filter((booking) => booking.crewId === crewId && booking.status !== "released") : [];
  };

  /** Project ids a viewer can see. */
  const visibleProjectIds = (all: SampleData, viewer: Viewer): Set<string> => {
    if (isStaff(viewer)) return new Set(all.projects.map((project) => project.id));
    if (viewer.role === "client") {
      const clientId = clientIdOf(all, viewer);
      return new Set(all.projects.filter((project) => project.clientId === clientId).map((project) => project.id));
    }
    const shootDayIds = new Set(ownBookings(all, viewer).map((booking) => booking.shootDayId));
    return new Set(all.shootDays.filter((shoot) => shootDayIds.has(shoot.id)).map((shoot) => shoot.projectId));
  };

  return {
    today: () => data().today,

    async clients(viewer) {
      const all = data();
      if (isStaff(viewer)) return all.clients;
      const clientId = clientIdOf(all, viewer);
      return all.clients.filter((client) => client.id === clientId);
    },

    async projects(viewer) {
      const all = data();
      const ids = visibleProjectIds(all, viewer);
      const projects = all.projects.filter((project) => ids.has(project.id));
      // Health is an internal judgement and the producer is internal too:
      // portal users get the project without them.
      if (isStaff(viewer)) return projects;
      return projects.map((project) => ({ ...project, health: null, producerId: null }));
    },

    projectFinancials: leadershipOnly((all) => all.projectFinancials),

    async tasks(viewer) {
      return isStaff(viewer) ? data().tasks : [];
    },

    async shootDays(viewer) {
      const all = data();
      if (isStaff(viewer)) return all.shootDays;
      if (viewer.role === "client") {
        const ids = visibleProjectIds(all, viewer);
        // Clients see dates and places, not internal call-sheet progress.
        return all.shootDays
          .filter((shoot) => ids.has(shoot.projectId))
          .map((shoot) => ({ ...shoot, callSheet: "not_started" as const }));
      }
      const shootDayIds = new Set(ownBookings(all, viewer).map((booking) => booking.shootDayId));
      return all.shootDays.filter((shoot) => shootDayIds.has(shoot.id));
    },

    async crew(viewer) {
      const all = data();
      if (isStaff(viewer)) return all.crew;
      const crewId = crewIdOf(all, viewer);
      return all.crew.filter((member) => member.id === crewId);
    },

    async crewBookings(viewer) {
      const all = data();
      if (isStaff(viewer)) return all.crewBookings;
      return ownBookings(all, viewer);
    },

    async deliverables(viewer) {
      const all = data();
      if (isStaff(viewer)) return all.deliverables;
      if (viewer.role === "client") {
        const ids = visibleProjectIds(all, viewer);
        return all.deliverables.filter((deliverable) => ids.has(deliverable.projectId));
      }
      return [];
    },

    async invoices(viewer) {
      const all = data();
      if (isLeadership(viewer)) return all.invoices;
      if (viewer.role === "client") {
        const clientId = clientIdOf(all, viewer);
        return all.invoices.filter((invoice) => invoice.clientId === clientId && invoice.status !== "draft");
      }
      return [];
    },

    async freelancerInvoices(viewer) {
      const all = data();
      if (isLeadership(viewer)) return all.freelancerInvoices;
      const crewId = crewIdOf(all, viewer);
      return crewId ? all.freelancerInvoices.filter((invoice) => invoice.crewId === crewId) : [];
    },

    clientFeedback: leadershipOnly((all) => all.clientFeedback),
    leads: leadershipOnly((all) => all.leads),
    staffCapacity: leadershipOnly((all) => all.staffCapacity),
    agentRuns: leadershipOnly((all) => all.agentRuns),
    agentBudgets: leadershipOnly((all) => all.agentBudgets),
  };
}
