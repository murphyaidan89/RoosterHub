import "server-only";

import type { Hub } from "@/lib/hub";

/** The signed-in freelancer's crew record and their live bookings. */
export async function crewContext(hub: Hub) {
  const [crew, bookings, shootDays, projects] = await Promise.all([hub.load("crew"), hub.load("crewBookings"), hub.load("shootDays"), hub.load("projects")]);
  const me = crew.find((row) => row.userId === hub.user.id) ?? null;
  const mine = me ? bookings.filter((row) => row.crewId === me.id) : [];
  const dayOf = new Map(shootDays.map((row) => [row.id, row]));
  const projectOf = new Map(projects.map((row) => [row.id, row]));
  return { me, mine, dayOf, projectOf, shootDays, crew, bookings };
}
