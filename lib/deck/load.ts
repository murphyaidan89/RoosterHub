import "server-only";

import type { DeckSectionData } from "@/components/deck/deck-view";
import type { Hub } from "@/lib/hub";
import { liveDeckContent } from "./live";
import { DECK_STAGE_LABELS } from "./sections";

/** A project's deck sections as the viewer may see them, with live sections filled in. */
export async function loadDeck(hub: Pick<Hub, "load">, projectId: string): Promise<{ deckId: string | null; status: string | null; sections: DeckSectionData[] }> {
  const [decks, sections, comments] = await Promise.all([hub.load("decks"), hub.load("deckSections"), hub.load("comments")]);
  const deck = decks.find((row) => row.projectId === projectId) ?? null;
  const live = await liveDeckContent(hub.load, projectId);
  const rows = sections.filter((row) => row.projectId === projectId).sort((a, b) => a.position - b.position);
  return {
    deckId: deck?.id ?? null,
    status: deck?.status ?? null,
    sections: rows.map((row) => ({
      id: row.id,
      title: row.title,
      stage: row.stage,
      stageLabel: DECK_STAGE_LABELS[row.stage],
      source: row.source,
      status: row.status,
      content: row.source === "live" ? (live[row.kind] ?? row.content) : row.content,
      clientVisible: row.clientVisible,
      crewVisible: row.crewVisible,
      internalOnly: row.internalOnly,
      comments: comments
        .filter((comment) => comment.recordTable === "deckSections" && comment.recordId === row.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((comment) => ({ id: comment.id, authorName: comment.authorName, body: comment.body, createdAt: comment.createdAt, audience: comment.audience })),
    })),
  };
}
