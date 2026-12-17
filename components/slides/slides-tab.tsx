import Link from "next/link";
import { Download, Eye, Pencil, Presentation } from "lucide-react";

import { makeGoogleSlides } from "@/app/actions/slides";
import { ActionButton } from "@/components/data/action-button";
import { Button } from "@/components/ui/button";
import { outboxStatus } from "@/integrations/google/outbox";
import type { Hub } from "@/lib/hub";
import { loadDeckInput } from "@/lib/slides/load";
import { buildDeck } from "@/lib/slides/build";
import { DECK_KIND_LABELS, DECK_KINDS, slidesFileId, slidesLinkKind, type DeckKind } from "@/lib/slides/model";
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

/** Both decks for a project page: previews, the editable Google Slides copy and exports. */
export async function DeckDecks({ hub, projectId, compact = false }: { hub: Hub; projectId: string; compact?: boolean }) {
  const [input, links, google] = await Promise.all([loadDeckInput(hub, projectId), deckLinks(hub, projectId), outboxStatus(hub.user).catch(() => ({ status: "sample" as const, canConvert: false }))]);
  if (!input) return null;
  const hint = googleHint(google);
  const ready = google.status !== "sample" && google.status !== "connect" && google.canConvert;

  return (
    <div className="flex flex-col gap-3" data-testid="project-decks">
      {!compact && (
        <p className="max-w-3xl text-sm text-muted-foreground">
          Two slide decks made from this project&apos;s details, deck sections, shoot days and crew, in Maverick Social&apos;s style. Make one in Google Slides to get an editable file in
          the project&apos;s Drive folder. Making it again creates a fresh copy from the latest details, so edits in an earlier copy are never overwritten.
        </p>
      )}
      {hint && <p className="rounded-md border border-info/40 bg-info-soft px-3 py-2 text-sm">{hint}</p>}
      {DECK_KINDS.map((kind) => {
        const deck = buildDeck(kind, input);
        const latest = links[kind][0];
        const fileId = latest ? slidesFileId(latest.url) : null;
        const actions = (
          <div className="flex flex-wrap items-start gap-2">
            {latest && (
              <Button asChild size="sm">
                <a href={latest.url} target="_blank" rel="noreferrer">
                  <Pencil className="size-3.5" /> Edit in Google Slides
                </a>
              </Button>
            )}
            {ready && (
              <ActionButton action={makeGoogleSlides.bind(null, projectId, kind)} label={latest ? "Make a fresh copy" : "Make in Google Slides"} variant={latest ? "outline" : "default"} />
            )}
            <Button asChild size="sm" variant="ghost">
              <Link href={`/projects/${projectId}/slides/${kind}`}>
                <Eye className="size-3.5" /> View
              </Link>
            </Button>
            {fileId && (
              <Button asChild size="sm" variant="outline">
                <a href={`https://docs.google.com/presentation/d/${encodeURIComponent(fileId)}/export/pdf`} target="_blank" rel="noreferrer">
                  <Download className="size-3.5" /> PDF
                </a>
              </Button>
            )}
            <Button asChild size="sm" variant="outline">
              <a href={`/api/projects/${projectId}/slides/${kind}`}>
                <Download className="size-3.5" /> PowerPoint
              </a>
            </Button>
          </div>
        );
        const meta = latest ? `Google Slides copy made ${latest.label.split(" · ").pop()}` : "No Google Slides copy yet";

        if (compact)
          return (
            <div key={kind} className="flex flex-wrap items-center gap-4 rounded-md border p-3">
              <Link href={`/projects/${projectId}/slides/${kind}`} className="w-44 shrink-0" aria-label={`View the ${DECK_KIND_LABELS[kind].toLowerCase()}`}>
                <SlideStrip deck={deck} limit={1} columns={1} />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div>
                  <div className="text-sm font-medium">{DECK_KIND_LABELS[kind]}</div>
                  <div className="text-xs text-muted-foreground">
                    {deck.slides.length} slides · {meta}
                  </div>
                </div>
                {actions}
              </div>
            </div>
          );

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
                <p className="mt-1 text-xs text-muted-foreground">{meta}</p>
              </div>
              {actions}
            </div>
            <Link href={`/projects/${projectId}/slides/${kind}`} className="mt-4 block">
              <SlideStrip deck={deck} limit={4} columns={4} />
            </Link>
          </section>
        );
      })}
    </div>
  );
}
