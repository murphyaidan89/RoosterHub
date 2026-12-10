import type { Phase, ProjectTemplate } from "@/lib/db/types";

/**
 * Task templates per project template (docs/modules/05-projects.md). Offsets
 * are days from the first shoot day (negative = before).
 */
export type TemplateTask = { title: string; phase: Phase; offset: number; length?: number };

const COMMON: TemplateTask[] = [
  { title: "Kick-off call and brief", phase: "pre_production", offset: -21 },
  { title: "Deck: concept routes to client", phase: "pre_production", offset: -16 },
  { title: "Deck sign-off", phase: "pre_production", offset: -12 },
  { title: "Shot list", phase: "pre_production", offset: -9 },
  { title: "Book crew and kit", phase: "pre_production", offset: -8 },
  { title: "Call sheet", phase: "production", offset: -2 },
  { title: "Shoot", phase: "production", offset: 0 },
  { title: "Offload and verify two copies", phase: "production", offset: 0 },
  { title: "Assembly edit", phase: "post", offset: 3, length: 3 },
  { title: "Internal review", phase: "post", offset: 7 },
  { title: "Client review round 1", phase: "post", offset: 9 },
  { title: "Grade and sound mix", phase: "post", offset: 13, length: 2 },
  { title: "Deliver finals and captions", phase: "delivery", offset: 17 },
  { title: "Final invoice", phase: "delivery", offset: 18 },
  { title: "Case study and feedback", phase: "delivery", offset: 25 },
];

const EXTRA: Record<ProjectTemplate, TemplateTask[]> = {
  golf: [
    { title: "Recce the course with the club", phase: "pre_production", offset: -10 },
    { title: "Club rules, tee times and buggy plan", phase: "pre_production", offset: -7 },
    { title: "Drone permission from the club", phase: "pre_production", offset: -6 },
  ],
  sports_event: [
    { title: "Accreditation and access passes", phase: "pre_production", offset: -10 },
    { title: "Same-day highlights workflow", phase: "pre_production", offset: -4 },
  ],
  hospitality: [
    { title: "Room and menu plan with the venue", phase: "pre_production", offset: -8 },
    { title: "Guest and staff release forms", phase: "pre_production", offset: -5 },
  ],
  other: [],
};

export function tasksForTemplate(template: ProjectTemplate): TemplateTask[] {
  return [...COMMON, ...EXTRA[template]].sort((a, b) => a.offset - b.offset);
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
