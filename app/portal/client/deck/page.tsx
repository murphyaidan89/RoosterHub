import type { Metadata } from "next";
import Link from "next/link";

import { DeckView } from "@/components/deck/deck-view";
import { PortalPage } from "@/components/portal/portal-page";
import { loadDeck } from "@/lib/deck/load";
import { anyHub } from "@/lib/hub";
import { cn } from "@/lib/utils";
import { projectTitle } from "@/lib/projects/code";

export const metadata: Metadata = { title: "Project deck" };

export default async function Page({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const hub = await anyHub();
  const [projects, decks] = await Promise.all([hub.load("projects"), hub.load("decks")]);
  const withDecks = projects.filter((project) => decks.some((deck) => deck.projectId === project.id));
  const { project: chosen } = await searchParams;
  const project = withDecks.find((row) => row.id === chosen) ?? withDecks[0];
  const deck = project ? await loadDeck(hub, project.id) : null;
  return (
    <PortalPage title="Project deck" description="Your version of the plan. Comment on any section, and approve each one when you're happy.">
      {withDecks.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {withDecks.map((row) => (
            <Link key={row.id} href={`/portal/client/deck?project=${row.id}`} className={cn("rounded-full border px-3 py-1 text-sm", row.id === project?.id && "border-highlight bg-highlight-soft")}>
              {projectTitle(row)}
            </Link>
          ))}
        </div>
      )}
      {project && deck ? <DeckView sections={deck.sections} projectId={project.id} mode="client" /> : <p className="text-sm text-muted-foreground">Your deck appears here once we start planning.</p>}
    </PortalPage>
  );
}
