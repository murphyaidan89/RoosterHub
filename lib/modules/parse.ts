import { rolesFromAudience, type Role } from "@/lib/auth/roles";

/**
 * Parses the module specs in docs/modules/*.md. Those files are the source of
 * truth for what each section will contain; the "Coming in phase X" pages
 * render straight from them, so the roadmap in the app never drifts from the
 * docs.
 */

export const FEATURE_PHASES = ["MVP", "v2", "v3"] as const;
export type FeaturePhase = (typeof FEATURE_PHASES)[number];

export type ModuleFeature = {
  page: string;
  feature: string;
  description: string;
  audience: string;
  roles: Role[];
  integrations: string[];
  phase: FeaturePhase;
  source: string;
};

export type ModuleDoc = {
  /** File name without extension, e.g. "05-projects". */
  id: string;
  /** Section number as written in the heading, e.g. "05" or "05b". */
  number: string;
  title: string;
  features: ModuleFeature[];
};

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function normalisePhase(raw: string): FeaturePhase {
  const value = raw.trim();
  if (value === "MVP" || value === "v2" || value === "v3") return value;
  throw new Error(`Unknown phase "${raw}"`);
}

export function parseModuleMarkdown(id: string, markdown: string): ModuleDoc {
  const lines = markdown.split(/\r?\n/);
  const heading = lines.find((line) => line.startsWith("# "));
  if (!heading) throw new Error(`Module ${id} has no heading`);
  const match = heading.replace(/^#\s+/, "").match(/^(\d+[a-z]?)\s+(.+)$/i);
  if (!match) throw new Error(`Module ${id} heading should start with its number: "${heading}"`);
  const [, number, title] = match;

  const tableLines = lines.filter((line) => line.trim().startsWith("|"));
  const [header, , ...rows] = tableLines;
  if (!header) throw new Error(`Module ${id} has no feature table`);
  const columns = splitRow(header).map((cell) => cell.toLowerCase());
  const col = (name: string) => {
    const index = columns.findIndex((column) => column.startsWith(name));
    if (index === -1) throw new Error(`Module ${id} is missing the "${name}" column`);
    return index;
  };
  const idx = {
    page: col("page"),
    feature: col("view"),
    description: col("what it does"),
    audience: col("who sees it"),
    integrations: col("integrations"),
    phase: col("phase"),
    source: col("source"),
  };

  const features = rows
    .map(splitRow)
    .filter((cells) => cells.length >= columns.length && cells.some(Boolean))
    .map<ModuleFeature>((cells) => ({
      page: cells[idx.page],
      feature: cells[idx.feature],
      description: cells[idx.description],
      audience: cells[idx.audience],
      roles: rolesFromAudience(cells[idx.audience]),
      integrations: cells[idx.integrations]
        .split(/[;,]/)
        .map((item) => item.trim())
        .filter(Boolean),
      phase: normalisePhase(cells[idx.phase]),
      source: cells[idx.source],
    }));

  return { id, number, title: title.trim(), features };
}

/** Features a role would be able to use once built ("Who sees it"). */
export function featuresForRole(doc: ModuleDoc, role: Role): ModuleFeature[] {
  if (role === "leadership") return doc.features;
  return doc.features.filter((feature) => feature.roles.includes(role));
}

export function countByPhase(features: ModuleFeature[]): Record<FeaturePhase, number> {
  const counts: Record<FeaturePhase, number> = { MVP: 0, v2: 0, v3: 0 };
  for (const feature of features) counts[feature.phase] += 1;
  return counts;
}

export type Milestone = { code: string; title: string; description: string; done: boolean };

/** Drops doc references like "(`docs/call-sheet.md`)" and markdown code ticks for display. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\s*\(`?docs\/[^)]*\)/g, "")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Reads the Phase 0 milestones (M0–M13) from docs/build-plan.md. */
export function parseBuildPlan(markdown: string): Milestone[] {
  const milestones: Milestone[] = [];
  const pattern = /^- \[( |x)\] \*\*(M\d+) ([^*]+?)\.\*\*\s*(.*)$/i;
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(pattern);
    if (!match) continue;
    const [, tick, code, title, description] = match;
    milestones.push({
      code,
      title: title.trim(),
      description: plainText(description),
      done: tick.toLowerCase() === "x",
    });
  }
  return milestones;
}
