/**
 * Project codes: "M-" and four random digits (M-4821), unique per project.
 * The code is the one reference used everywhere for a project: invoices,
 * reviews, footage, the Google Drive folder and every file in it.
 *
 * Supabase gives the code in a database trigger (lib/projects/code-sql.ts);
 * the in-memory store calls newProjectCode() here. Both use the same rules.
 */
export const PROJECT_CODE_PATTERN = /^M-\d{4}$/;

export function isProjectCode(value: unknown): value is string {
  return typeof value === "string" && PROJECT_CODE_PATTERN.test(value);
}

/** A random free code. Throws if (nearly) all 9,000 are taken. */
export function newProjectCode(taken: Iterable<string | null | undefined>, random: () => number = Math.random): string {
  const used = new Set<string>();
  for (const code of taken) if (code) used.add(code);
  for (let attempt = 0; attempt < 200; attempt++) {
    const candidate = `M-${1000 + Math.floor(random() * 9000)}`;
    if (!used.has(candidate)) return candidate;
  }
  // Fall back to the first free code in order, so a crowded list still works.
  for (let n = 1000; n <= 9999; n++) if (!used.has(`M-${n}`)) return `M-${n}`;
  throw new Error("No free project code found.");
}

/** "M-4821 · Kilbrannagh · Summer film", or just the name before the project has a code. */
export function projectTitle(project: { name: string; code?: string | null }): string {
  return project.code ? `${project.code} · ${project.name}` : project.name;
}
