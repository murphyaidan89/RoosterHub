import Link from "next/link";
import { Download, ExternalLink, Presentation } from "lucide-react";

import { makeGoogleSlides } from "@/app/actions/slides";
import { ActionButton } from "@/components/data/action-button";
import { Button } from "@/components/ui/button";
import { outboxStatus } from "@/integrations/google/outbox";
import type { Hub } from "@/lib/hub";
import { loadDeckInput } from "@/lib/slides/load";
import { buildDeck } from "@/lib/slides/build";
import { DECK_KIND_LABELS, DECK_KINDS, slidesLinkKind, type DeckKind } from "@/lib/slides/model";
import { SlideStrip } from "./slide-view";

const BLURB: Record<DeckKind, string> = {
  pre_production: "Brief, concept routes, look and sound, deliverables, shot list, location, timeline and brand rules. For the team and the client.",
  shoot_day: "One section per shoot day: times, light and weather, running order, getting there, crew contacts, shots and kit, safety. For crew on the day. No rates or budgets.",
};

/** The latest Google Slides file for each deck, newest first (from project_links). */
export async function deckLinks(hub: Pick<Hub, "load">, projectId: string) {
  // Until the project-links patch has run, there are simply no saved links.
  const links = (await hub.load("projectLinks").catch(() => [])).filter((row) => row.projectId === projectId);
  const byKind = (kind: DeckKind) => links.filter((row) => row.kind === slidesLinkKind(kind)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { pre_production: byKind("pre_production"), shoot_day: byKind("shoot_day") };
}

function googleHint(status: Awaited<ReturnType<typeof outboxStatus>>): string | null {
  if (status.status === "sample") return "Google isn't set up in this hub, so decks can only be downloaded as PowerPoint for now.";
  if (status.status === "connect") return "Connect Google (Settings → Integrations → Connect Google) to make these straight into Google Slides.";
  if (!status.canConvert) return "To make Google Slides, go to Settings → Integrations → Reconnect Google and tick every box Google shows (Drive included).";
  return null;
}

/** Project page → Slides: both decks, previewed from the hub, made into Google Slides on request. */
export async function SlidesTab({ hub, projectId }: { hub: Hub; projectId: string }) {
  const [input, links, google] = await Promise.all([loadDeckInput(hub, projectId), deckLinks(hub, projectId), outboxStatus(hub.user).catch(() => ({ status: "sample" as const, canConvert: false }))]);
  if (!input) return null;
  const hint = googleHint(google);
  const ready = google.status !== "sample" && google.status !== "connect" && google.canConvert;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Two decks made from this project&apos;s details, deck sections, shoot days and crew, in Maverick Social&apos;s style. Make one into Google Slides and it becomes an ordinary,
        editable file in Google Drive. Making it again creates a fresh copy from the latest details, so edits in an earlier copy are never overwritten.
      </p>
      {hint && <p className="rounded-md border border-info/40 bg-info-soft px-3 py-2 text-sm">{hint}</p>}
      {DECK_KINDS.map((kind) => {
        const deck = buildDeck(kind, input);
        const latest = links[kind][0];
        return (
          <section key={kind} className="rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Presentation className="size-4 text-muted-foreground" />
                  {DECK_KIND_LABELS[kind]}
                  <span className="text-xs font-normal text-muted-foreground">{deck.slides.length} slides</span>
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{BLURB[kind]}</p>
                {latest && <p className="mt-1 text-xs text-muted-foreground">Latest Google Slides copy: {latest.label.split(" · ").pop()}</p>}
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {latest && (
                  <Button asChild size="sm">
                    <a href={latest.url} target="_blank" rel="noreferrer">
                      Open in Google Slides <ExternalLink className="size-3" />
                    </a>
                  </Button>
                )}
                {ready && (
                  <ActionButton
                    action={makeGoogleSlides.bind(null, projectId, kind)}
                    label={latest ? "Make a fresh copy" : "Make in Google Slides"}
                    variant={latest ? "outline" : "default"}
                  />
                )}
                <Button asChild size="sm" variant="outline">
                  <a href={`/api/projects/${projectId}/slides/${kind}`}>
                    <Download className="size-3.5" /> PowerPoint
                  </a>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link href={`/projects/${projectId}/slides/${kind}`}>View all slides</Link>
                </Button>
              </div>
            </div>
            <div className="mt-4">
              <SlideStrip deck={deck} limit={4} columns={4} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
