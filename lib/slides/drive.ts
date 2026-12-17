import "server-only";

import type { Hub } from "@/lib/hub";
import type { DeckKind } from "./model";

/**
 * Where a deck goes in Drive. Once per-project Drive folders exist this
 * returns the project's deck folder and a file name carrying the project
 * code; until then null, and the deck lands in the person's Drive root.
 */
export async function deckFolder(
  hub: Pick<Hub, "user" | "actor" | "load">,
  projectId: string,
  kind: DeckKind,
  fileName: string,
): Promise<{ folderId: string; fileName: string } | null> {
  void hub;
  void projectId;
  void kind;
  void fileName;
  return null;
}
