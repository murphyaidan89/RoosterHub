import type { DayForecast } from "@/integrations/weather";
import { formatDate, formatLongDate } from "@/lib/dates";
import type {
  BrandKit,
  Client,
  Crew,
  CrewBooking,
  DeckSection,
  Deliverable,
  Equipment,
  Location,
  Project,
  ShootDay,
  Shot,
} from "@/lib/db/types";
import { optionLabel, tierName } from "@/lib/labels";
import {
  chunk,
  DECK_KIND_LABELS,
  paginate,
  para,
  parseMarkdown,
  parseRuns,
  type Card,
  type DeckKind,
  type Fact,
  type Paragraph,
  type Slide,
  type SlideDeck,
  type TimelineItem,
} from "./model";

/**
 * Builds the pre-production and shoot day decks from what the hub knows:
 * the project record, the deck sections (AI drafts and team edits), shoot
 * days, shots, crew, kit and the forecast. Pure, so it is easy to test.
 *
 * Neither deck ever shows rates, budgets, margins or internal notes
 * (CLAUDE.md rule 1): both are meant to be shared with crew or the client.
 */
export type DeckInput = {
  project: Pick<
    Project,
    | "id"
    | "name"
    | "template"
    | "tier"
    | "startDate"
    | "endDate"
    | "reviewRounds"
    | "summary"
    | "rainLimitPct"
    | "windLimitMph"
  > & { code?: string | null };
  client: (Pick<Client, "name"> & { brandKit: BrandKit | null }) | null;
  producer: {
    fullName: string;
    phone: string | null;
    email: string | null;
  } | null;
  location: Pick<
    Location,
    | "name"
    | "address"
    | "lat"
    | "lng"
    | "parking"
    | "reportTo"
    | "contactName"
    | "contactPhone"
    | "what3words"
    | "rules"
    | "nearestAe"
    | "kind"
  > | null;
  /** Deck sections by kind (only those the viewer may see; never the budget). */
  sections: Record<
    string,
    Pick<DeckSection, "content" | "status" | "source" | "title">
  >;
  deliverables: Pick<
    Deliverable,
    "title" | "platform" | "aspect" | "durationSec" | "captions" | "due"
  >[];
  shots: Pick<
    Shot,
    "number" | "description" | "place" | "timeOfDay" | "aspects" | "shootDayId"
  >[];
  shootDays: (Pick<
    ShootDay,
    | "id"
    | "date"
    | "backupDate"
    | "location"
    | "dayNumber"
    | "callTime"
    | "firstShot"
    | "lunch"
    | "wrapTime"
    | "outdoor"
    | "runningOrder"
    | "notes"
  > & {
    location_?: DeckInput["location"];
    forecast: DayForecast | null;
    crew: {
      role: CrewBooking["role"];
      name: Crew["name"];
      phone: Crew["phone"];
    }[];
    kit: Pick<Equipment, "name" | "category">[];
  })[];
};

const dash = "–";
const fileDate = (iso: string) => formatDate(iso);
const isAi = (section: DeckInput["sections"][string] | undefined) =>
  section?.source === "ai" && section.status === "ai_draft";

function textSlides(
  input: DeckInput,
  kind: string,
  title: string,
  kicker: string,
): Slide[] {
  const section = input.sections[kind];
  const body = parseMarkdown(section?.content);
  if (!body.length) return [];
  return paginate(body, 13, 95).map((page, i) => ({
    layout: "text" as const,
    kicker,
    title: i ? `${title} (cont.)` : title,
    body: page,
    ai: isAi(section),
  }));
}

/** "**Route A · First light.** Text" paragraphs → one card per route. */
export function routeCards(content: string | null | undefined): {
  cards: Card[];
  footnote?: string;
} {
  const paragraphs = parseMarkdown(content);
  const cards: Card[] = [];
  const loose: string[] = [];
  for (const paragraph of paragraphs) {
    const [first, ...rest] = paragraph.runs;
    if (first?.bold && !paragraph.bullet) {
      const body = rest
        .map((run) => ({ ...run, text: run.text }))
        .filter((run) => run.text.trim());
      if (body.length)
        body[0] = { ...body[0], text: body[0].text.replace(/^\s+/, "") };
      cards.push({
        title: first.text.replace(/[.:]\s*$/, ""),
        body: body.length ? [{ runs: body }] : [],
      });
    } else if (cards.length && paragraph.bullet) {
      cards[cards.length - 1].body.push(paragraph);
    } else {
      loose.push(paragraph.runs.map((run) => run.text).join(""));
    }
  }
  return { cards, footnote: loose.join(" ") || undefined };
}

function cardSlides(
  input: DeckInput,
  kind: string,
  title: string,
  kicker: string,
): Slide[] {
  const section = input.sections[kind];
  const { cards, footnote } = routeCards(section?.content);
  if (cards.length < 2 || cards.length > 4)
    return textSlides(input, kind, title, kicker);
  return [
    { layout: "columns", kicker, title, cards, footnote, ai: isAi(section) },
  ];
}

/** Two sections side by side (e.g. mood and visual style), when both are short enough. */
function pairSlide(
  input: DeckInput,
  left: [string, string],
  right: [string, string],
  title: string,
  kicker: string,
): Slide[] {
  const a = input.sections[left[0]];
  const b = input.sections[right[0]];
  const cards = [
    a ? { title: left[1], body: parseMarkdown(a.content) } : null,
    b ? { title: right[1], body: parseMarkdown(b.content) } : null,
  ].filter((card): card is Card => Boolean(card && card.body.length));
  if (!cards.length) return [];
  const long = cards.some(
    (card) =>
      card.body.reduce(
        (sum, p) => sum + p.runs.reduce((s, r) => s + r.text.length, 0),
        0,
      ) > 650,
  );
  if (long || cards.length === 1)
    return [
      ...textSlides(input, left[0], left[1], kicker),
      ...textSlides(input, right[0], right[1], kicker),
    ];
  return [{ layout: "columns", kicker, title, cards, ai: isAi(a) || isAi(b) }];
}

function locationFacts(location: NonNullable<DeckInput["location"]>): Fact[] {
  return [
    { label: "Address", value: location.address || location.name },
    location.reportTo ? { label: "Report to", value: location.reportTo } : null,
    location.parking ? { label: "Parking", value: location.parking } : null,
    location.contactName
      ? {
          label: "On-site contact",
          value: `${location.contactName}${location.contactPhone ? `, ${location.contactPhone}` : ""}`,
        }
      : null,
    location.what3words
      ? { label: "what3words", value: location.what3words }
      : null,
    {
      label: "Nearest A&E",
      value: location.nearestAe || "Check before the day",
    },
  ].filter((fact): fact is Fact => Boolean(fact));
}

const directions = (
  location: NonNullable<DeckInput["location"]>,
): Paragraph => ({
  runs: [
    { text: "Directions: ", bold: true },
    {
      text: "open in Google Maps",
      link: `https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`,
    },
  ],
});

function coverSubtitle(input: DeckInput): string[] {
  const { project } = input;
  const tier = project.tier ? tierName(project.template, project.tier) : null;
  return [
    [input.client?.name, optionLabel("template", project.template), tier]
      .filter(Boolean)
      .join(" · "),
    `${formatDate(project.startDate)} to ${formatDate(project.endDate)}${input.location ? ` · ${input.location.name}` : ""}`,
  ];
}

const deckFileName = (input: DeckInput, kind: DeckKind) =>
  [
    input.project.code,
    input.project.name,
    DECK_KIND_LABELS[kind].replace(/ deck$/, " deck"),
  ]
    .filter(Boolean)
    .join(" · ");

/* ------------------------------------------------------------------ */
/* Pre-production deck                                                 */
/* ------------------------------------------------------------------ */

export function buildPreProductionDeck(input: DeckInput): SlideDeck {
  const { project } = input;
  const golf = project.template === "golf";
  const slides: Slide[] = [];

  slides.push({
    layout: "cover",
    title: project.name,
    deckLabel: "Pre-production deck",
    subtitle: coverSubtitle(input),
  });

  const tier = project.tier ? tierName(project.template, project.tier) : null;
  const facts: Fact[] = [
    { label: "Client", value: input.client?.name ?? dash },
    {
      label: "Package",
      value: [optionLabel("template", project.template), tier]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: "Dates",
      value: `${formatDate(project.startDate)} to ${formatDate(project.endDate)}`,
    },
    { label: "Location", value: input.location?.name ?? "To be confirmed" },
    { label: "Producer", value: input.producer?.fullName ?? "To be confirmed" },
    {
      label: "Shoot days",
      value: input.shootDays.length
        ? input.shootDays.map((day) => formatDate(day.date)).join(", ")
        : "To be scheduled",
    },
    { label: "Deliverables", value: `${input.deliverables.length}` },
    {
      label: "Client reviews",
      value: `${project.reviewRounds} round${project.reviewRounds === 1 ? "" : "s"} in Frame.io`,
    },
  ];
  slides.push({
    layout: "facts",
    kicker: "Overview",
    title: "At a glance",
    facts,
    body: project.summary ? [para(project.summary)] : undefined,
  });

  slides.push({
    layout: "section",
    number: "01",
    title: "The idea",
    blurb: "Brief, audience, routes and the look we're going for.",
  });
  slides.push(...textSlides(input, "brief", "Brief & objectives", "The idea"));
  slides.push(
    ...textSlides(input, "audience", "Audience & platforms", "The idea"),
  );
  slides.push(...cardSlides(input, "concepts", "Concept routes", "The idea"));
  slides.push(
    ...pairSlide(
      input,
      ["mood", "Mood & references"],
      ["style", "Visual style"],
      "Mood & visual style",
      "The idea",
    ),
  );
  slides.push(
    ...pairSlide(
      input,
      ["music", "Music & sound"],
      ["script", "Story & VO"],
      "Sound & story",
      "The idea",
    ),
  );

  slides.push({
    layout: "section",
    number: "02",
    title: "The plan",
    blurb: "What we're making, what we'll shoot, where and when.",
  });
  const deliverableRows = input.deliverables.map((row) => [
    row.title,
    row.platform,
    row.aspect,
    `${row.durationSec}s`,
    row.captions ? "Yes" : "No",
    formatDate(row.due),
  ]);
  for (const [i, rows] of chunk(deliverableRows, 9).entries())
    slides.push({
      layout: "table",
      kicker: "The plan",
      title: i ? "Deliverables (cont.)" : "Deliverables",
      columns: [
        { label: "Deliverable", width: 4 },
        { label: "Platform", width: 2 },
        { label: "Ratio", width: 1.2 },
        { label: "Length", width: 1.2 },
        { label: "Captions", width: 1.2 },
        { label: "Due", width: 1.6 },
      ],
      rows,
      empty: "Deliverables are added as the scope is agreed.",
    });

  const shotRows = input.shots.map((shot) => [
    `${shot.number}`,
    shot.description,
    shot.place,
    shot.timeOfDay,
    shot.aspects.join(" / "),
  ]);
  for (const [i, rows] of chunk(shotRows, 9).entries())
    slides.push({
      layout: "table",
      kicker: "The plan",
      title: i ? "Shot list (cont.)" : "Shot list",
      columns: [
        { label: "#", width: 0.6 },
        { label: "Shot", width: 5.4 },
        { label: "Where", width: 2.2 },
        { label: "Light", width: 1.6 },
        { label: "Ratios", width: 1.4 },
      ],
      rows,
      empty: "The shot list is built in pre-production.",
    });

  if (input.location) {
    slides.push({
      layout: "facts",
      kicker: "The plan",
      title: input.location.name,
      facts: locationFacts(input.location),
      body: [directions(input.location)],
    });
  }
  if (golf)
    slides.push(
      ...textSlides(input, "club_rules", "Club rules & logistics", "The plan"),
    );
  slides.push(
    ...textSlides(input, "talent", "Talent & interviews", "The plan"),
  );

  if (input.shootDays.length) {
    slides.push({
      layout: "table",
      kicker: "The plan",
      title: "Shoot days",
      columns: [
        { label: "Day", width: 0.8 },
        { label: "Date", width: 2.4 },
        { label: "Backup", width: 1.6 },
        { label: "Where", width: 3.4 },
        { label: "Call", width: 1 },
        { label: "Wrap", width: 1 },
      ],
      rows: input.shootDays.map((day) => [
        `${day.dayNumber}`,
        formatLongDate(day.date),
        day.backupDate ? fileDate(day.backupDate) : dash,
        day.location,
        day.callTime,
        day.wrapTime ?? dash,
      ]),
    });
  }

  const timeline: TimelineItem[] = [
    { when: formatDate(project.startDate), what: "Kick-off" },
    ...input.shootDays.map((day) => ({
      when: formatDate(day.date),
      what: `Shoot day ${day.dayNumber}: ${day.location}`,
      tag: "Shoot",
    })),
    ...input.deliverables
      .slice(0, 6)
      .map((row) => ({
        when: formatDate(row.due),
        what: `${row.title} due`,
        sort: row.due,
      })),
    { when: formatDate(project.endDate), what: "Wrap" },
  ];
  const sortKey = (when: string) => when.split("/").reverse().join("-");
  slides.push({
    layout: "timeline",
    kicker: "The plan",
    title: "Timeline",
    items: timeline
      .sort((a, b) => sortKey(a.when).localeCompare(sortKey(b.when)))
      .slice(0, 9),
  });

  const brand = input.client?.brandKit;
  if (brand) {
    slides.push({
      layout: "columns",
      kicker: "The plan",
      title: "Brand guidelines & mandatories",
      cards: [
        {
          title: "Look",
          body: [
            para(brand.colours.join(", ") || dash, { label: "Colours" }),
            para(brand.fonts.join(", ") || dash, { label: "Fonts" }),
            para(brand.handles.join(", ") || dash, { label: "Handles" }),
          ],
        },
        {
          title: "Do",
          body: brand.dos.map((item) => para(item, { bullet: true })),
        },
        {
          title: "Don't",
          body: brand.donts.map((item) => para(item, { bullet: true })),
        },
      ],
    });
  }

  slides.push({
    layout: "closing",
    title: "Next steps",
    body: [
      para(
        "Sign off the concept route and shot list so we can lock the shoot plan.",
        { bullet: true },
      ),
      para("Confirm talent, interviewees and access with the location.", {
        bullet: true,
      }),
      para("We'll send the shoot day deck and call sheet before each shoot.", {
        bullet: true,
      }),
      ...(input.producer
        ? [
            para(
              `${input.producer.fullName}${input.producer.phone ? `, ${input.producer.phone}` : ""}${input.producer.email ? `, ${input.producer.email}` : ""}`,
              { label: "Producer:" },
            ),
          ]
        : []),
    ],
  });

  return {
    kind: "pre_production",
    fileName: deckFileName(input, "pre_production"),
    projectName: project.name,
    slides,
  };
}

/* ------------------------------------------------------------------ */
/* Shoot day deck                                                      */
/* ------------------------------------------------------------------ */

/** "06:15 · Crew call" lines from the AI's running order, used when the shoot day has none. */
export function runningOrderFromText(
  content: string | null | undefined,
): TimelineItem[] {
  return (content ?? "")
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•]\s+/, "").trim())
    .map((line) => line.match(/^(\d{1,2}[:.]\d{2})\s*[·\-–:]\s*(.+)$/))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .map((match) => ({
      when: match[1].replace(".", ":"),
      what: parseRuns(match[2])
        .map((run) => run.text)
        .join(""),
    }));
}

const CATEGORY_LABELS: Record<Equipment["category"], string> = {
  camera: "Camera",
  lens: "Lenses",
  drone: "Drone",
  sound: "Sound",
  grip: "Grip",
  lighting: "Lighting",
};

export function buildShootDayDeck(input: DeckInput): SlideDeck {
  const { project } = input;
  const slides: Slide[] = [];
  const days = input.shootDays;
  const dates = days.map((day) => formatDate(day.date));
  slides.push({
    layout: "cover",
    title: project.name,
    deckLabel: "Shoot day deck",
    subtitle: [
      [
        input.client?.name,
        days.length
          ? `${days.length} shoot day${days.length === 1 ? "" : "s"}`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
      dates.length ? dates.join(" · ") : "Shoot days to be scheduled",
    ],
  });

  if (!days.length) {
    slides.push({
      layout: "text",
      kicker: "Shoot day",
      title: "No shoot days yet",
      body: [
        para(
          "Add shoot days on the project's Shoot days tab, then make this deck again.",
        ),
      ],
    });
  }

  const aiRunningOrder = runningOrderFromText(
    input.sections.running_order?.content,
  );
  const safety = parseMarkdown(input.sections.safety?.content);

  for (const day of days) {
    const kicker = `Day ${day.dayNumber} · ${formatDate(day.date)}`;
    const location = day.location_ ?? input.location;
    const forecast = day.forecast;
    if (days.length > 1)
      slides.push({
        layout: "section",
        number: String(day.dayNumber).padStart(2, "0"),
        title: formatLongDate(day.date),
        blurb: day.location,
      });

    const facts: Fact[] = [
      { label: "Crew call", value: day.callTime },
      { label: "First shot", value: day.firstShot ?? dash },
      { label: "Lunch", value: day.lunch ?? dash },
      { label: "Wrap", value: day.wrapTime ?? dash },
      ...(forecast
        ? [
            {
              label: "Sunrise / sunset",
              value: `${forecast.sunrise} / ${forecast.sunset}`,
            },
            { label: "Golden hour", value: forecast.goldenHour },
            {
              label:
                forecast.kind === "typical" ? "Weather (typical)" : "Weather",
              value: `${forecast.summary}, ${forecast.tempC}°C`,
              note: `Rain ${forecast.rainPct}% · wind ${forecast.windMph} mph`,
            },
          ]
        : []),
      {
        label: "Backup date",
        value: day.backupDate ? formatDate(day.backupDate) : "None set",
      },
    ];
    slides.push({
      layout: "facts",
      kicker,
      title: "The day at a glance",
      facts,
      body: [para(day.location, { label: "Where:" })],
    });

    const order: TimelineItem[] = day.runningOrder.length
      ? day.runningOrder.map((item) => ({ when: item.time, what: item.item }))
      : aiRunningOrder;
    const fromAi =
      !day.runningOrder.length &&
      aiRunningOrder.length > 0 &&
      isAi(input.sections.running_order);
    for (const [i, items] of chunk(order, 9).entries())
      slides.push({
        layout: "timeline",
        kicker,
        title: i ? "Running order (cont.)" : "Running order",
        items,
        ai: fromAi,
      });

    if (location)
      slides.push({
        layout: "facts",
        kicker,
        title: `Getting there: ${location.name}`,
        facts: locationFacts(location),
        body: [directions(location)],
      });

    const crewRows = day.crew.map((member) => [
      member.role,
      member.name,
      member.phone ?? dash,
    ]);
    slides.push({
      layout: "table",
      kicker,
      title: "Crew & contacts",
      columns: [
        { label: "Role", width: 3 },
        { label: "Name", width: 4 },
        { label: "Phone", width: 3 },
      ],
      rows: [
        ...(input.producer
          ? [
              [
                "Producer",
                input.producer.fullName,
                input.producer.phone ?? dash,
              ],
            ]
          : []),
        ...crewRows,
      ].slice(0, 12),
      empty: "Crew are confirmed closer to the shoot.",
    });

    const dayShots = input.shots.filter(
      (shot) =>
        shot.shootDayId === day.id || (!shot.shootDayId && days.length === 1),
    );
    if (dayShots.length)
      for (const [i, rows] of chunk(
        dayShots.map((shot) => [
          `${shot.number}`,
          shot.description,
          shot.place,
          shot.timeOfDay,
          "☐",
        ]),
        9,
      ).entries())
        slides.push({
          layout: "table",
          kicker,
          title: i ? "Shot list (cont.)" : "Shot list",
          columns: [
            { label: "#", width: 0.6 },
            { label: "Shot", width: 5.6 },
            { label: "Where", width: 2.2 },
            { label: "Light", width: 1.6 },
            { label: "Got it", width: 1 },
          ],
          rows,
        });

    const kitBy = new Map<string, string[]>();
    for (const item of day.kit)
      kitBy.set(CATEGORY_LABELS[item.category], [
        ...(kitBy.get(CATEGORY_LABELS[item.category]) ?? []),
        item.name,
      ]);
    if (kitBy.size)
      slides.push({
        layout: "columns",
        kicker,
        title: "Kit list",
        cards: [...kitBy.entries()]
          .slice(0, 4)
          .map(([title, names]) => ({
            title,
            body: names.map((name) => para(name, { bullet: true })),
          })),
      });

    const weatherPlan = day.outdoor
      ? `Outdoor shoot. We move to the backup date if rain is over ${project.rainLimitPct}% or wind over ${project.windLimitMph} mph${day.backupDate ? ` (backup ${formatDate(day.backupDate)})` : ""}. Bring waterproofs and layers.`
      : "Indoor shoot: weather shouldn't affect the plan.";
    slides.push({
      layout: "text",
      kicker,
      title: "Safety & weather plan",
      body: [
        para(weatherPlan, { label: "Weather." }),
        ...(location?.rules
          ? [para(location.rules, { label: "Site rules." })]
          : []),
        ...(safety.length
          ? safety
          : [
              para(location?.nearestAe ?? "Check before the day.", {
                label: "Nearest A&E:",
              }),
            ]),
      ],
    });
  }

  slides.push({
    layout: "closing",
    title: "Wrap",
    body: [
      para(
        "Offload every card twice before leaving the location and log it in the hub.",
        { bullet: true },
      ),
      para(
        "Report any accident, near miss or damage in the hub the same day.",
        { bullet: true },
      ),
      para("Leave the location as we found it. Thank the on-site contact.", {
        bullet: true,
      }),
      ...(input.producer
        ? [
            para(
              `${input.producer.fullName}${input.producer.phone ? `, ${input.producer.phone}` : ""}`,
              { label: "Questions on the day:" },
            ),
          ]
        : []),
    ],
  });

  return {
    kind: "shoot_day",
    fileName: deckFileName(input, "shoot_day"),
    projectName: project.name,
    slides,
  };
}

export function buildDeck(kind: DeckKind, input: DeckInput): SlideDeck {
  return kind === "pre_production"
    ? buildPreProductionDeck(input)
    : buildShootDayDeck(input);
}
