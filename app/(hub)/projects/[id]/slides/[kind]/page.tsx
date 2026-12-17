import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";

import { makeGoogleSlides } from "@/app/actions/slides";
import { ActionButton } from "@/components/data/action-button";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { SlideStrip } from "@/components/slides/slide-view";
import { deckLinks } from "@/components/slides/slides-tab";
import { Button } from "@/components/ui/button";
import { outboxStatus } from "@/integrations/google/outbox";
import { staffHub } from "@/lib/hub";
import { buildDeck } from "@/lib/slides/build";
import { loadDeckInput } from "@/lib/slides/load";
import { DECK_KIND_LABELS, DECK_KINDS, slidesFileId, type DeckKind } from "@/lib/slides/model";

export const metadata: Metadata = { title: "Deck" };

/**
 * One deck, full size. When a Google Slides copy exists it is shown first,
 * embedded, so the team's edits in Slides are what you see; the hub's own
 * preview of the latest details follows.
 */
export default async function SlidesPage({ params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind: kindValue } = await params;
  if (!DECK_KINDS.includes(kindValue as DeckKind)) notFound();
  const kind = kindValue as DeckKind;
  const hub = await staffHub();
  const [input, links, google] = await Promise.all([loadDeckInput(hub, id), deckLinks(hub, id), outboxStatus(hub.user).catch(() => ({ status: "sample" as const, canConvert: false }))]);
  if (!input) notFound();
  const deck = buildDeck(kind, input);
  const latest = links[kind][0];
  const fileId = latest ? slidesFileId(latest.url) : null;
  const ready = google.status !== "sample" && google.status !== "connect" && google.canConvert;

  return (
    <PageBody>
      <PageHeader
        crumbs={[
          { label: "Projects", href: "/projects" },
          { label: input.project.name, href: `/projects/${id}?tab=slides` },
        ]}
        title={DECK_KIND_LABELS[kind]}
        description={`${deck.slides.length} slides, made from the project's latest details.`}
        actions={
          <>
            {latest && (
              <Button asChild size="sm">
                <a href={latest.url} target="_blank" rel="noreferrer">
                  Open in Google Slides <ExternalLink className="size-3" />
                </a>
              </Button>
            )}
            {ready && <ActionButton action={makeGoogleSlides.bind(null, id, kind)} label={latest ? "Make a fresh copy" : "Make in Google Slides"} variant={latest ? "outline" : "default"} />}
            <Button asChild size="sm" variant="outline">
              <a href={`/api/projects/${id}/slides/${kind}`}>
                <Download className="size-3.5" /> PowerPoint
              </a>
            </Button>
          </>
        }
      />
      {fileId && (
        <section className="mb-8 flex flex-col gap-2">
          <h2 className="text-sm font-semibold">In Google Slides (with the team&apos;s edits)</h2>
          <div className="aspect-[16/10] w-full overflow-hidden rounded-md border bg-muted">
            <iframe
              title={`${DECK_KIND_LABELS[kind]} in Google Slides`}
              src={`https://docs.google.com/presentation/d/${encodeURIComponent(fileId)}/embed?start=false&loop=false`}
              className="size-full"
              allowFullScreen
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Blank? Your browser needs to be signed in to the Google account that owns the file. Use Open in Google Slides instead.
            {links[kind].length > 1 && " Earlier copies are on the Files & links tab."}
          </p>
        </section>
      )}
      <h2 className="mb-3 text-sm font-semibold">{fileId ? "From the hub's latest details" : "Preview"}</h2>
      <SlideStrip deck={deck} />
    </PageBody>
  );
}
