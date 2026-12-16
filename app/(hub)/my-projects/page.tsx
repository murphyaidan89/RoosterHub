import type { Metadata } from "next";

import { ProjectsView } from "../projects/projects-view";

export const metadata: Metadata = { title: "My Projects" };

/** Personal → My Projects: the projects you produce, are booked on or have a task on. */
export default async function MyProjectsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <ProjectsView scope="mine" tab={tab} />;
}
