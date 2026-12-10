/**
 * The deck agent's drafting, used in mock mode (no API key) and as the
 * structure the model fills in live mode. Writes the "AI draft" sections of
 * docs/deck-builder.md from the brief and what the hub already knows.
 */
export type DeckDraftInput = {
  projectName: string;
  clientName: string;
  template: string;
  tierLabel: string | null;
  place: string;
  objective: string;
  keyMessages: string;
  audience: string;
  mustHaves: string;
  toneWords: string[];
  platforms: string[];
};

export function draftDeckSections(input: DeckDraftInput): Record<string, string> {
  const tone = input.toneWords.length ? input.toneWords.join(", ") : "calm, premium, honest";
  const platforms = input.platforms.length ? input.platforms.join(", ") : "Instagram, TikTok, YouTube";
  const golf = input.template === "golf";
  const place = input.place || input.clientName;

  return {
    brief: [
      `**Objective.** ${input.objective || `Show ${input.clientName} at its best for the coming season.`}`,
      `**Key messages.** ${input.keyMessages || "Quality of the experience; warmth of the welcome; easy to book."}`,
      `**Success looks like.** Saves and shares above the club's current average, more booking-page visits in the four weeks after launch, and footage the team can reuse all season.`,
      input.mustHaves ? `**Must-haves.** ${input.mustHaves}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    audience: [
      `**Who it's for.** ${input.audience || "Existing members, lapsed members and visiting golfers within a two-hour drive."}`,
      `**Platforms.** ${platforms}.`,
      "- Instagram Reels and TikTok: 9:16, hook in the first second, captions on by default.",
      "- YouTube and website: 16:9 hero film, longer story, chapters for the course tour.",
      "- Facebook: 1:1 cut-downs for the older member base and paid boosts.",
    ].join("\n"),
    concepts: [
      `**Route A · First light.** ${place} before anyone else is out: mist on the fairways, the greenkeeper's first cut, the first tee shot as the sun clears the trees. Quiet, confident, premium.`,
      `**Route B · The member's day.** One member's day from car park to nineteenth hole, told in their own words. Warm and human; shows the welcome as much as the course.`,
      golf
        ? `**Route C · Hole by hole.** A signature-hole series: each reel is one hole with a drone reveal, a pro's tip and a one-line fact. Built for a steady drip of posts all season.`
        : `**Route C · Behind the scenes.** The people who make ${input.clientName} what it is, in short portraits. Built for a steady drip of posts all season.`,
      "",
      "_Recommendation: Route A for the hero film, Route C for the social series._",
    ].join("\n"),
    mood: [
      "- Low sun, long shadows, dew on the grass; warm highlights, natural greens.",
      "- Slow, deliberate camera: gimbal walks and locked-off wides, drone reveals at golden hour.",
      "- Reference: early-morning links golf films and premium hotel brand films (links saved as references, not copies).",
      `- Tone words from the brief: ${tone}.`,
    ].join("\n"),
    style: [
      "**Look.** Natural, slightly warm grade; protect skin tones and the greens.",
      "**Framing.** Compose for 9:16 first with 16:9 protected; keep titles inside the platform safe zones.",
      "**Movement.** Gimbal for walk-and-talks, slider for detail, drone for scale. No handheld shake.",
      "**Graphics.** Club typeface and colours from the brand kit; minimal lower thirds.",
    ].join("\n\n"),
    music: [
      "**Mood.** Building, optimistic, unhurried. 90 to 110 BPM.",
      "**Sound.** Real sound up front: club on ball, birdsong, the clubhouse at lunch.",
      `**Licence.** ${input.tierLabel === "Albatross" ? "Premium licence for the hero film; library for social." : "Library music cleared for organic and paid social."}`,
    ].join("\n\n"),
    script: [
      "**Story outline.** Arrival → first tee → the course opens up → the welcome inside → the view from the terrace → call to action.",
      "**Interview questions.** What makes a round here different? Which hole do visitors talk about? What's new this season?",
      `**VO lines (draft).** “Some places you play. Some places you come back to.” · “${input.clientName}. Your season starts here.”`,
    ].join("\n\n"),
    club_rules: [
      "- Dress code applies to all crew on the course: collared shirts, no denim, soft-spiked or flat shoes.",
      "- Buggies on paths only within 30 yards of greens; no vehicles on greens or tees.",
      "- Members have priority: hold for play, never film members without consent.",
      "- Report to the pro shop on arrival; parking in the far end of the members' car park.",
      "- Lunch in the clubhouse at 12:30, booked by the producer.",
    ].join("\n"),
    running_order: [
      "06:15 · Crew call and kit check at the pro shop",
      "06:45 · Sunrise drone: signature holes, mist on the fairways",
      "08:00 · First tee sequence with the club professional",
      "10:00 · Course tour: holes 4 to 9, gimbal and long lens",
      "12:30 · Lunch in the clubhouse",
      "13:30 · Interviews: general manager and a long-standing member",
      "15:30 · Clubhouse, terrace and food details",
      "17:30 · Golden hour drone and closing shots",
      "18:45 · Wrap, card offload and checks",
    ].join("\n"),
  };
}
