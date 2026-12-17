import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { TableName } from "@/lib/db/registry";
import { loadSlideDeck } from "@/lib/slides/load";
import { DECK_KINDS, type DeckKind } from "@/lib/slides/model";
import { deckToPptx, PPTX_TYPE } from "@/lib/slides/pptx";

/**
 * Downloads a project's deck as PowerPoint, made fresh from the hub's data.
 * Staff only; every read runs as the signed-in person, so permissions apply.
 * Opening the file from Google Drive turns it into Google Slides.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Sign in first.", { status: 401 });
  if (user.role !== "leadership" && user.role !== "employee")
    return new NextResponse("Only the team can download decks.", {
      status: 403,
    });
  const { id, kind } = await params;
  if (!DECK_KINDS.includes(kind as DeckKind))
    return new NextResponse("Unknown deck.", { status: 404 });
  const viewer = { id: user.id, role: user.role };
  const store = getStore();
  const deck = await loadSlideDeck(
    { load: <N extends TableName>(table: N) => store.list(viewer, table) },
    id,
    kind as DeckKind,
  );
  if (!deck)
    return new NextResponse(
      "That project doesn't exist or you can't open it.",
      { status: 404 },
    );
  const bytes = await deckToPptx(deck);
  const fileName = `${deck.fileName}.pptx`;
  const asciiName = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": PPTX_TYPE,
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
