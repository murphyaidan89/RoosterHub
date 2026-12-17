import { mkdirSync, writeFileSync } from "node:fs";

import PizZip from "pizzip";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

import {
  createLiveOutbox,
  mockOutbox,
  OutboxUnavailable,
} from "@/integrations/google/outbox";
import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import {
  createMemoryStore,
  resetMemoryStoreForTests,
} from "@/lib/db/memory-store";
import type { TableName } from "@/lib/db/registry";
import {
  buildPreProductionDeck,
  buildShootDayDeck,
  routeCards,
  runningOrderFromText,
} from "@/lib/slides/build";
import { loadDeckInput } from "@/lib/slides/load";
import {
  paginate,
  parseMarkdown,
  parseRuns,
  plainText,
  slidesFileId,
  type Slide,
  type SlideDeck,
} from "@/lib/slides/model";
import { deckToPptx } from "@/lib/slides/pptx";

process.env.WEATHER_PROVIDER = "mock";

const viewer = (role: Role) => ({ id: demoUserForRole(role).id, role });

function textOf(slide: Slide): string {
  const parts: string[] = [slide.title, slide.kicker ?? ""];
  if ("body" in slide && slide.body) parts.push(...slide.body.map(plainText));
  if (slide.layout === "cover") parts.push(...slide.subtitle);
  if (slide.layout === "facts")
    parts.push(
      ...slide.facts.flatMap((fact) => [
        fact.label,
        fact.value,
        fact.note ?? "",
      ]),
    );
  if (slide.layout === "columns")
    parts.push(
      ...slide.cards.flatMap((card) => [
        card.title,
        ...card.body.map(plainText),
      ]),
    );
  if (slide.layout === "table") parts.push(...slide.rows.flat());
  if (slide.layout === "timeline")
    parts.push(...slide.items.flatMap((item) => [item.when, item.what]));
  return parts.join("\n");
}
const deckText = (deck: SlideDeck) => deck.slides.map(textOf).join("\n");

describe("deck text helpers", () => {
  it("parses bold, links and bullets", () => {
    expect(
      parseRuns(
        "**Objective.** Show [the club](https://example.com) at its best",
      ),
    ).toEqual([
      { text: "Objective.", bold: true },
      { text: " Show " },
      { text: "the club", link: "https://example.com" },
      { text: " at its best" },
    ]);
    const paragraphs = parseMarkdown("Intro\n- one\n- two");
    expect(paragraphs.map((p) => p.bullet)).toEqual([false, true, true]);
    expect(
      paginate(
        parseMarkdown(
          Array.from({ length: 30 }, (_, i) => `- line ${i}`).join("\n"),
        ),
        13,
        95,
      ),
    ).toHaveLength(3);
  });

  it("turns concept routes into cards and running orders into times", () => {
    const { cards, footnote } = routeCards(
      "**Route A · First light.** Mist.\n**Route B · Day.** Warm.\n\n_Recommendation: Route A._",
    );
    expect(cards.map((card) => card.title)).toEqual([
      "Route A · First light",
      "Route B · Day",
    ]);
    expect(footnote).toBe("Recommendation: Route A.");
    expect(
      runningOrderFromText("06:15 · Crew call\n- 7.30 – Drone\nnot a time"),
    ).toEqual([
      { when: "06:15", what: "Crew call" },
      { when: "7:30", what: "Drone" },
    ]);
  });

  it("reads the file id from a Slides link", () => {
    expect(
      slidesFileId(
        "https://docs.google.com/presentation/d/abc_D-1/edit?usp=drivesdk",
      ),
    ).toBe("abc_D-1");
    expect(slidesFileId("https://example.com")).toBeNull();
  });
});

describe("decks from the starting records", () => {
  let input: NonNullable<Awaited<ReturnType<typeof loadDeckInput>>>;
  let employeeInput: NonNullable<Awaited<ReturnType<typeof loadDeckInput>>>;

  beforeAll(async () => {
    resetMemoryStoreForTests();
    const store = createMemoryStore(() => new Date("2026-12-17T10:00:00Z"));
    const loader = (role: Role) => ({
      load: <N extends TableName>(table: N) => store.list(viewer(role), table),
    });
    const projects = await store.list(viewer("leadership"), "projects");
    const days = await store.list(viewer("leadership"), "shootDays");
    // The project with the most shoot days tells the fullest story.
    const project = [...projects].sort(
      (a, b) =>
        days.filter((d) => d.projectId === b.id).length -
        days.filter((d) => d.projectId === a.id).length,
    )[0];
    input = (await loadDeckInput(loader("leadership"), project.id))!;
    employeeInput = (await loadDeckInput(loader("employee"), project.id))!;
  });

  it("builds a pre-production deck with the plan and no money", async () => {
    const deck = buildPreProductionDeck(input);
    const titles = deck.slides.map((slide) => slide.title);
    expect(deck.slides[0].layout).toBe("cover");
    expect(titles).toEqual(
      expect.arrayContaining([
        "At a glance",
        "Deliverables",
        "Shot list",
        "Timeline",
        "Next steps",
      ]),
    );
    const text = deckText(deck);
    expect(text).not.toMatch(/€|£|\$\d|budget summary|margin|day rate/i);
  });

  it("builds a shoot day deck per day with crew contacts but no rates", () => {
    const deck = buildShootDayDeck(input);
    const titles = deck.slides.map((slide) => slide.title);
    expect(titles).toEqual(
      expect.arrayContaining([
        "The day at a glance",
        "Running order",
        "Crew & contacts",
        "Safety & weather plan",
        "Wrap",
      ]),
    );
    expect(
      titles.filter((title) => title === "The day at a glance"),
    ).toHaveLength(input.shootDays.length);
    expect(deckText(deck)).not.toMatch(/€|£|\$\d|rate card|day rate|margin/i);
  });

  it("gives an employee the same deck (nothing on it is Leadership-only)", () => {
    expect(deckText(buildShootDayDeck(employeeInput))).toBe(
      deckText(buildShootDayDeck(input)),
    );
  });

  it("writes a PowerPoint file Google can convert", async () => {
    for (const deck of [
      buildPreProductionDeck(input),
      buildShootDayDeck(input),
    ]) {
      const bytes = await deckToPptx(deck, new Date("2026-12-17T10:00:00Z"));
      const zip = new PizZip(bytes);
      const slides = Object.keys(zip.files).filter((name) =>
        /^ppt\/slides\/slide\d+\.xml$/.test(name),
      );
      expect(slides).toHaveLength(deck.slides.length);
      expect(zip.file("ppt/slides/slide1.xml")!.asText()).toContain("Figtree");
      if (process.env.SLIDES_OUT) {
        mkdirSync(process.env.SLIDES_OUT, { recursive: true });
        writeFileSync(`${process.env.SLIDES_OUT}/${deck.kind}.pptx`, bytes);
        writeFileSync(
          `${process.env.SLIDES_OUT}/${deck.kind}.json`,
          JSON.stringify(deck, null, 2),
        );
      }
    }
  });
});

describe("Google Slides upload", () => {
  it("asks Drive to convert the PowerPoint into Slides, in the folder given", async () => {
    const calls: { url: string; body: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({
        url,
        body: Buffer.from(init.body as Uint8Array).toString("latin1"),
      });
      return new Response(
        JSON.stringify({
          id: "file123",
          webViewLink: "https://docs.google.com/presentation/d/file123/edit",
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const file = await createLiveOutbox("token", fetchImpl).uploadAsSlides(
      new Uint8Array([1, 2, 3]),
      "M-0001 · Deck",
      "folder9",
    );
    expect(file).toEqual({
      id: "file123",
      url: "https://docs.google.com/presentation/d/file123/edit",
    });
    expect(calls[0].url).toContain("fields=id,webViewLink");
    expect(calls[0].body).toContain(
      '"mimeType":"application/vnd.google-apps.presentation"',
    );
    expect(calls[0].body).toContain('"parents":["folder9"]');
  });

  it("the mock refuses, so the hub says to connect Google", async () => {
    await expect(
      mockOutbox.uploadAsSlides(new Uint8Array(), "x"),
    ).rejects.toBeInstanceOf(OutboxUnavailable);
  });
});
