import type { DeckSection } from "@/lib/db/types";

/**
 * The deck's sections, in order, from docs/deck-builder.md. "ai" sections are
 * first written by the deck agent, "live" sections render straight from hub
 * tables, "team" sections are filled in by people.
 */
export type DeckSectionSpec = {
  kind: string;
  title: string;
  stage: DeckSection["stage"];
  source: DeckSection["source"];
  owner: string;
  clientVisible: boolean;
  crewVisible: boolean;
  internalOnly?: boolean;
  /** Golf-only sections are skipped for other templates. */
  golfOnly?: boolean;
};

export const DECK_SECTIONS: readonly DeckSectionSpec[] = [
  { kind: "cover", title: "Cover", stage: "concept", source: "live", owner: "Auto", clientVisible: true, crewVisible: true },
  { kind: "brief", title: "Brief & objectives", stage: "concept", source: "ai", owner: "Producer", clientVisible: true, crewVisible: true },
  { kind: "audience", title: "Audience & platforms", stage: "concept", source: "ai", owner: "Producer", clientVisible: true, crewVisible: false },
  { kind: "deliverables", title: "Deliverables", stage: "concept", source: "live", owner: "Producer", clientVisible: true, crewVisible: true },
  { kind: "concepts", title: "Concept routes", stage: "concept", source: "ai", owner: "Creative lead", clientVisible: true, crewVisible: false },
  { kind: "mood", title: "Mood board & references", stage: "concept", source: "ai", owner: "Creative lead", clientVisible: true, crewVisible: true },
  { kind: "style", title: "Visual style", stage: "concept", source: "ai", owner: "Director / DP", clientVisible: true, crewVisible: true },
  { kind: "music", title: "Music & sound direction", stage: "concept", source: "ai", owner: "Editor", clientVisible: true, crewVisible: false },
  { kind: "script", title: "Script / narrative / VO", stage: "concept", source: "ai", owner: "Creative lead", clientVisible: true, crewVisible: true },
  { kind: "shots", title: "Shot list", stage: "pre_production", source: "live", owner: "Director", clientVisible: true, crewVisible: true },
  { kind: "location", title: "Location", stage: "pre_production", source: "live", owner: "Producer", clientVisible: true, crewVisible: true },
  { kind: "club_rules", title: "Club rules & logistics", stage: "pre_production", source: "ai", owner: "Producer", clientVisible: true, crewVisible: true, golfOnly: true },
  { kind: "talent", title: "Talent & interviews", stage: "pre_production", source: "team", owner: "Producer", clientVisible: true, crewVisible: true },
  { kind: "timeline", title: "Timeline", stage: "pre_production", source: "live", owner: "Producer", clientVisible: true, crewVisible: false },
  { kind: "brand", title: "Brand guidelines & mandatories", stage: "pre_production", source: "live", owner: "Producer", clientVisible: true, crewVisible: true },
  { kind: "budget", title: "Budget summary", stage: "pre_production", source: "live", owner: "Leadership & Ops", clientVisible: false, crewVisible: false, internalOnly: true },
  { kind: "running_order", title: "Running order", stage: "shoot_day", source: "ai", owner: "Producer / 1st AD", clientVisible: true, crewVisible: true },
  { kind: "call_sheet", title: "Call sheet", stage: "shoot_day", source: "live", owner: "Producer", clientVisible: false, crewVisible: true },
  { kind: "crew", title: "Crew & contacts", stage: "shoot_day", source: "live", owner: "Producer", clientVisible: true, crewVisible: true },
  { kind: "kit", title: "Kit list", stage: "shoot_day", source: "live", owner: "DP", clientVisible: false, crewVisible: true },
  { kind: "safety", title: "Safety", stage: "shoot_day", source: "live", owner: "Producer", clientVisible: false, crewVisible: true },
  { kind: "post_plan", title: "Post plan & delivery specs", stage: "post", source: "live", owner: "Editor", clientVisible: true, crewVisible: false },
  { kind: "approvals", title: "Approvals log", stage: "post", source: "live", owner: "Auto", clientVisible: true, crewVisible: false },
];

export const DECK_STAGE_LABELS: Record<DeckSection["stage"], string> = {
  concept: "Concept",
  pre_production: "Pre-production",
  shoot_day: "Shoot day",
  post: "Post & delivery",
};

/** Kinds whose content is rendered live from hub tables rather than stored text. */
export const LIVE_KINDS = new Set(DECK_SECTIONS.filter((spec) => spec.source === "live").map((spec) => spec.kind));
