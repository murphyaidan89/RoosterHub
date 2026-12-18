/**
 * The wrap report (Aidan, 18/12/2026): one look back at a project for pricing
 * and the next pitch. `teamSummary` is the money-free text filed in Knowledge.
 */
export type WrapFacts = {
  projectName: string;
  code: string | null;
  client: string;
  start: string;
  end: string;
  shootDays: number;
  shootDaysMoved: number;
  incidents: number;
  deliverables: number;
  delivered: number;
  reviewRoundsUsed: number;
  reviewRoundsIncluded: number;
  hours: number | null;
  hoursByPerson: { name: string; hours: number }[];
  feedback: { score: number; comment: string }[];
  lessons: string;
};

const dmy = (iso: string) => iso.split("-").reverse().join("/");

export function teamSummary(facts: WrapFacts): string {
  const lines = [
    `# Wrap report · ${facts.code ? `${facts.code} · ` : ""}${facts.projectName}`,
    "",
    `Client: ${facts.client}. Ran ${dmy(facts.start)} to ${dmy(facts.end)}.`,
    "",
    `- Shoot days: ${facts.shootDays}${facts.shootDaysMoved ? ` (${facts.shootDaysMoved} moved)` : ""}`,
    `- Deliverables: ${facts.delivered} of ${facts.deliverables} delivered`,
    `- Review rounds: ${facts.reviewRoundsUsed} used of ${facts.reviewRoundsIncluded} in the package`,
    `- Incidents logged: ${facts.incidents}`,
    ...(facts.hours !== null ? [`- Hours logged: ${facts.hours}`] : []),
    ...(facts.feedback.length ? ["", "## Client feedback", ...facts.feedback.map((row) => `- ${row.score}/10: ${row.comment}`)] : []),
    "",
    "## What we'd keep and change",
    facts.lessons.trim() || "Not written yet.",
  ];
  return lines.join("\n");
}
