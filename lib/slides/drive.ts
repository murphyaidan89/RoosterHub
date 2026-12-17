import "server-only";

import { driveFolderFor } from "@/lib/drive/project-files";
import type { Hub } from "@/lib/hub";
import { DECK_KIND_LABELS, type DeckKind } from "./model";

/**
 * Where a deck goes in Drive: the project's Drive folder (made if missing),
 * in the template folder that holds decks, named with the project code.
 * Null when Drive isn't connected in this browser; the deck then lands in the
 * person's Drive root under its own name.
 */
export async function deckFolder(hub: Pick<Hub, "user" | "actor" | "load">, projectId: string, kind: DeckKind): Promise<{ folderId: string; fileName: string } | null> {
  const project = (await hub.load("projects")).find((row) => row.id === projectId);
  if (!project) return null;
  const place = await driveFolderFor(hub.user, hub.actor, project, "deck", DECK_KIND_LABELS[kind]);
  return place ? { folderId: place.folderId, fileName: place.fileName.replace(/\.pptx$/i, "") } : null;
}
