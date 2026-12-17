"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getGoogleOutbox } from "@/integrations/google/outbox";
import { getStore, PermissionError } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { staffHub } from "@/lib/hub";
import { deckFolder } from "@/lib/slides/drive";
import { loadSlideDeck } from "@/lib/slides/load";
import {
  DECK_KIND_LABELS,
  DECK_KINDS,
  slidesLinkKind,
  type DeckKind,
} from "@/lib/slides/model";
import { deckToPptx } from "@/lib/slides/pptx";

type Result =
  | { ok: true; message: string; url?: string }
  | { ok: false; error: string };

const kindSchema = z.enum(DECK_KINDS as [DeckKind, ...DeckKind[]]);

/**
 * Makes a deck as a new Google Slides file in the person's own Drive and
 * links it on the project. Each press makes a fresh file, so edits the team
 * made in an earlier one are never overwritten; earlier versions stay listed.
 */
export async function makeGoogleSlides(
  projectId: string,
  kindValue: string,
): Promise<Result> {
  try {
    const kind = kindSchema.parse(kindValue);
    const id = z.string().min(1).parse(projectId);
    const hub = await staffHub();
    const deck = await loadSlideDeck(hub, id, kind);
    if (!deck) return { ok: false, error: "Project not found." };

    const google = await getGoogleOutbox(hub.user).catch(() => null);
    if (!google || google.status === "sample")
      return {
        ok: false,
        error:
          "Google isn't set up in this hub yet, so the deck can't go to Google Slides. Use Download PowerPoint for now.",
      };
    if (google.status === "connect")
      return {
        ok: false,
        error:
          "Connect Google first (Settings → Integrations → Connect Google), then try again.",
      };
    if (!google.canConvert)
      return {
        ok: false,
        error:
          "Google needs connecting again to make Slides: Settings → Integrations → Reconnect Google, and tick every box Google shows (Drive included).",
      };

    const pptx = await deckToPptx(deck);
    const folder = await deckFolder(hub, id, kind, deck.fileName).catch(
      (error) => {
        console.error(
          "Deck folder lookup failed; saving to the Drive root",
          error,
        );
        return null;
      },
    );
    const file = await google.outbox.uploadAsSlides(
      pptx,
      folder?.fileName ?? deck.fileName,
      folder?.folderId ?? null,
    );

    const label = `${DECK_KIND_LABELS[kind]} · Google Slides · ${formatDateTime(new Date())}`;
    let saved = true;
    // Until the project-links patch has run the table is missing: still hand back the link.
    await getStore()
      .insert(hub.actor, "projectLinks", {
        projectId: id,
        label,
        url: file.url,
        kind: slidesLinkKind(kind),
      })
      .catch((error) => {
        console.error("Couldn't save the Slides link on the project", error);
        saved = false;
      });
    revalidatePath(`/projects/${id}`, "layout");
    return {
      ok: true,
      url: file.url,
      message: saved
        ? `${DECK_KIND_LABELS[kind]} made in Google Slides${folder ? " in the project's Drive folder" : " in your Google Drive"}.`
        : `${DECK_KIND_LABELS[kind]} made in Google Slides. The hub couldn't save the link on the project, so open it now and keep the link.`,
    };
  } catch (error) {
    if (error instanceof PermissionError)
      return { ok: false, error: error.message };
    if (error instanceof z.ZodError)
      return { ok: false, error: "That deck type isn't known." };
    console.error("Making Google Slides failed", error);
    const message =
      error instanceof Error ? error.message : "Something went wrong.";
    if (
      /Drive API has not been used|is disabled|accessNotConfigured/i.test(
        message,
      )
    )
      return {
        ok: false,
        error:
          "Google Drive is switched off for the hub's Google project. Turn on the Google Drive API (see the Google setup guide), then try again.",
      };
    return { ok: false, error: message };
  }
}
