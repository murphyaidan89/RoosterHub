/**
 * One slide deck, described once and drawn twice: as a .pptx (which Google
 * Drive turns into an editable Google Slides file) and as the in-hub preview.
 * Keeping both renderers on this model means what the team previews is what
 * lands in Google Slides.
 */

export type DeckKind = "pre_production" | "shoot_day";

export const DECK_KINDS: readonly DeckKind[] = ["pre_production", "shoot_day"];

export const DECK_KIND_LABELS: Record<DeckKind, string> = {
  pre_production: "Pre-production deck",
  shoot_day: "Shoot day deck",
};

/** The kind stored on project_links rows that point at a deck's Google Slides file. */
export const slidesLinkKind = (kind: DeckKind) => `slides_${kind}`;

/** The Google Slides file id from an "Open in Google Slides" link. */
export function slidesFileId(url: string): string | null {
  return url.match(/docs\.google\.com\/presentation\/d\/([\w-]+)/)?.[1] ?? null;
}

export type Run = { text: string; bold?: boolean; link?: string };
export type Paragraph = { runs: Run[]; bullet?: boolean };
export type Fact = { label: string; value: string; note?: string };
export type Card = { title: string; body: Paragraph[] };
export type TimelineItem = { when: string; what: string; tag?: string };

type Base = {
  /** Small label above the title, e.g. "Concept" or "Day 1 · 14/03/2027". */
  kicker?: string;
  title: string;
  /** Marks slides first written by the AI (EU AI Act Article 50). */
  ai?: boolean;
};

export type Slide =
  | (Base & { layout: "cover"; subtitle: string[]; deckLabel: string })
  | (Base & { layout: "section"; number: string; blurb?: string })
  | (Base & { layout: "text"; body: Paragraph[] })
  | (Base & { layout: "columns"; cards: Card[]; footnote?: string })
  | (Base & { layout: "facts"; facts: Fact[]; body?: Paragraph[] })
  | (Base & {
      layout: "table";
      columns: { label: string; width: number }[];
      rows: string[][];
      empty?: string;
    })
  | (Base & { layout: "timeline"; items: TimelineItem[] })
  | (Base & { layout: "closing"; body: Paragraph[] });

export type SlideDeck = {
  kind: DeckKind;
  /** File name in Drive, without extension. */
  fileName: string;
  projectName: string;
  slides: Slide[];
};

/** Maverick Social's palette (docs/decisions.md): monochrome, accents for meaning only. */
export const BRAND = {
  black: "151413",
  panel: "1c1b19",
  raised: "2e2b27",
  cream: "efe7d6",
  stone: "a59e90",
  stoneDark: "6e685e",
  gold: "e6b960",
  violet: "c3a8ee",
  font: "Figtree",
  /** The M monogram (app/icon.svg) as points in a 64 × 64 box. */
  monogram: [
    [14, 46],
    [14, 18],
    [21.2, 18],
    [32, 35.4],
    [42.8, 18],
    [50, 18],
    [50, 46],
    [43.4, 46],
    [43.4, 29.6],
    [34.2, 44],
    [29.8, 44],
    [20.6, 29.6],
    [20.6, 46],
  ] as [number, number][],
} as const;

/* ------------------------------------------------------------------ */
/* Light markdown → paragraphs                                         */
/* ------------------------------------------------------------------ */

/** Splits "**bold** and [a link](https://…)" into runs. Underscore italics are dropped to plain text. */
export function parseRuns(line: string): Run[] {
  const runs: Run[] = [];
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    if (match.index > last) runs.push({ text: line.slice(last, match.index) });
    if (match[1] !== undefined) runs.push({ text: match[1], bold: true });
    else runs.push({ text: match[2], link: match[3] });
    last = match.index + match[0].length;
  }
  if (last < line.length) runs.push({ text: line.slice(last) });
  return runs
    .map((run) => ({
      ...run,
      text: run.text.replace(/(^|\s)_([^_]+)_(?=\s|$|[.,;:])/g, "$1$2"),
    }))
    .filter((run) => run.text.length > 0);
}

/** Section text as the deck agent and team write it (light markdown) → paragraphs. */
export function parseMarkdown(text: string | null | undefined): Paragraph[] {
  if (!text) return [];
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bullet = /^[-*•]\s+/.test(line);
      return {
        runs: parseRuns(bullet ? line.replace(/^[-*•]\s+/, "") : line),
        bullet,
      };
    });
}

export const plainText = (paragraph: Paragraph) =>
  paragraph.runs.map((run) => run.text).join("");

export const para = (
  text: string,
  opts: { bullet?: boolean; label?: string } = {},
): Paragraph => ({
  bullet: opts.bullet,
  runs: opts.label
    ? [{ text: `${opts.label} `, bold: true }, { text }]
    : [{ text }],
});

/** Rough line count of paragraphs in a text box of the given width (in characters). */
export function lineCount(
  paragraphs: Paragraph[],
  charsPerLine: number,
): number {
  return paragraphs.reduce(
    (sum, paragraph) =>
      sum + Math.max(1, Math.ceil(plainText(paragraph).length / charsPerLine)),
    0,
  );
}

/** Splits paragraphs into slide-sized pages. */
export function paginate(
  paragraphs: Paragraph[],
  maxLines: number,
  charsPerLine: number,
): Paragraph[][] {
  const pages: Paragraph[][] = [];
  let page: Paragraph[] = [];
  let used = 0;
  for (const paragraph of paragraphs) {
    const lines = lineCount([paragraph], charsPerLine);
    if (page.length && used + lines > maxLines) {
      pages.push(page);
      page = [];
      used = 0;
    }
    page.push(paragraph);
    used += lines;
  }
  if (page.length) pages.push(page);
  return pages.length ? pages : [[]];
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out.length ? out : [[]];
}
