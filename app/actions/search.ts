"use server";

import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { projectTitle } from "@/lib/projects/code";

export type SearchHit = { group: string; title: string; detail: string; href: string };

/** ⌘K record search, as the signed-in person: only what their role can read comes back. */
export async function searchRecords(query: string): Promise<SearchHit[]> {
  const user = await getSessionUser();
  if (!user || (user.role !== "leadership" && user.role !== "employee")) return [];
  const term = query.trim().toLowerCase();
  if (term.length < 2) return [];
  const viewer = { id: user.id, role: user.role };
  const store = getStore();
  const [projects, clients, crew, tasks, invoices, deliverables, contacts] = await Promise.all([
    store.list(viewer, "projects"),
    store.list(viewer, "clients"),
    store.list(viewer, "crew"),
    store.list(viewer, "tasks"),
    store.list(viewer, "invoices"),
    store.list(viewer, "deliverables"),
    store.list(viewer, "contacts"),
  ]);
  const has = (...values: (string | null | undefined)[]) => values.some((value) => value?.toLowerCase().includes(term));
  const projectName = (id: string) => {
    const project = projects.find((row) => row.id === id);
    return project ? projectTitle(project) : "";
  };
  // Searching a project code ("M26-4821" or "4821") finds the project and everything on it.
  const codeProjects = new Set(projects.filter((row) => row.code && has(row.code)).map((row) => row.id));
  const hits: SearchHit[] = [
    ...projects.filter((row) => has(row.name, row.code)).slice(0, 5).map((row) => ({ group: "Projects", title: projectTitle(row), detail: row.nextMilestone, href: `/projects/${row.id}` })),
    ...clients.filter((row) => has(row.name, ...row.brands)).slice(0, 4).map((row) => ({ group: "Clients", title: row.name, detail: row.brands.join(", "), href: "/sales?tab=clients" })),
    ...crew.filter((row) => has(row.name, row.role, row.baseTown)).slice(0, 5).map((row) => ({ group: "Crew", title: row.name, detail: `${row.role} · ${row.baseTown}`, href: `/crew/${row.id}` })),
    ...tasks.filter((row) => has(row.title)).slice(0, 5).map((row) => ({ group: "Tasks", title: row.title, detail: projectName(row.projectId), href: `/projects/${row.projectId}?tab=tasks` })),
    ...deliverables.filter((row) => has(row.title)).slice(0, 4).map((row) => ({ group: "Deliverables", title: row.title, detail: projectName(row.projectId), href: `/projects/${row.projectId}?tab=deliverables` })),
    ...invoices.filter((row) => has(row.number) || codeProjects.has(row.projectId)).slice(0, 4).map((row) => ({ group: "Invoices", title: row.number, detail: projectName(row.projectId), href: "/finance?tab=invoices" })),
    ...contacts.filter((row) => has(row.name, row.company)).slice(0, 4).map((row) => ({ group: "Contacts", title: row.name, detail: row.company, href: "/crew?tab=contacts" })),
  ];
  return hits.slice(0, 24);
}
