import type { Row } from "./registry";
import type { PolicyContext, Viewer } from "./policies";

/** The rows a policy context is built from. */
export type ContextSource = {
  profiles: Row<"profiles">[];
  projects: Row<"projects">[];
  crew: Row<"crew">[];
  crewBookings: Row<"crewBookings">[];
  shootDays: Row<"shootDays">[];
  deliverables: Row<"deliverables">[];
};

/**
 * Works out what a viewer can reach: their client company or crew record,
 * the projects and shoot days they can see. Mirrors the SQL helpers
 * my_client_id(), my_crew_id(), can_see_project() and booked_shoot_day().
 */
export function buildPolicyContext(viewer: Viewer, all: ContextSource): PolicyContext & { projectClients: Set<string> } {
  const profile = all.profiles.find((candidate) => candidate.id === viewer.id);
  const staff = viewer.role === "leadership" || viewer.role === "employee";
  const clientId = viewer.role === "client" ? (profile?.clientId ?? null) : null;
  const crewId = viewer.role === "freelance" ? (all.crew.find((member) => member.userId === viewer.id)?.id ?? null) : null;

  const ownBookings = crewId
    ? all.crewBookings.filter((booking) => booking.crewId === crewId && booking.status !== "released" && booking.status !== "declined")
    : [];
  const shootDayIds = new Set(ownBookings.map((booking) => booking.shootDayId));

  let projectIds: Set<string>;
  if (staff) projectIds = new Set(all.projects.map((project) => project.id));
  else if (clientId) projectIds = new Set(all.projects.filter((project) => project.clientId === clientId).map((project) => project.id));
  else projectIds = new Set(ownBookings.map((booking) => booking.projectId));

  const coCrewIds = new Set(
    all.crewBookings
      .filter((booking) => shootDayIds.has(booking.shootDayId) && booking.status === "confirmed")
      .map((booking) => booking.crewId),
  );

  const locationIds = new Set<string>();
  for (const project of all.projects) if (projectIds.has(project.id) && project.locationId) locationIds.add(project.locationId);
  for (const shoot of all.shootDays) {
    const visible = staff || (clientId ? projectIds.has(shoot.projectId) : shootDayIds.has(shoot.id));
    if (visible && shoot.locationId) locationIds.add(shoot.locationId);
  }

  const deliverableIds = new Set(all.deliverables.filter((item) => projectIds.has(item.projectId)).map((item) => item.id));
  const projectClients = new Set(all.projects.filter((project) => projectIds.has(project.id)).map((project) => project.clientId));
  const profileRoles = new Map(all.profiles.map((candidate) => [candidate.id, candidate.role]));

  return { viewer, clientId, crewId, projectIds, shootDayIds, coCrewIds, locationIds, deliverableIds, profileRoles, projectClients };
}
