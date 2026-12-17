/**
 * Project codes: "M", the two-digit year the project was made, a dash and four
 * random digits (M26-4821), unique per project. The code is the one reference
 * used everywhere for a project: invoices, reviews, footage, the Google Drive
 * folder and every file in it. The year says when a project is from at a glance.
 *
 * Supabase gives the code in a database trigger (lib/projects/code-sql.ts);
 * the in-memory store calls newProjectCode() here. Both use the same rules,
 * and the year is taken in Irish time (Europe/Dublin).
 */
export const PROJECT_CODE_PATTERN = /^M\d{2}-\d{4}$/;

export function isProjectCode(value: unknown): value is string {
  return typeof value === "string" && PROJECT_CODE_PATTERN.test(value);
}

/** "26" for a date in 2026, in Irish time. */
export function codeYear(at: Date = new Date()): string {
  const year = new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", year: "numeric" }).format(at);
  return year.slice(-2);
}

/** A random free code for the year of `at`. Throws if all 9,000 for that year are taken. */
export function newProjectCode(taken: Iterable<string | null | undefined>, random: () => number = Math.random, at: Date = new Date()): string {
  const prefix = `M${codeYear(at)}-`;
  const used = new Set<string>();
  for (const code of taken) if (code) used.add(code);
  for (let attempt = 0; attempt < 200; attempt++) {
    const candidate = `${prefix}${1000 + Math.floor(random() * 9000)}`;
    if (!used.has(candidate)) return candidate;
  }
  // Fall back to the first free code in order, so a crowded year still works.
  for (let n = 1000; n <= 9999; n++) if (!used.has(`${prefix}${n}`)) return `${prefix}${n}`;
  throw new Error("No free project code found for this year.");
}

/** "M26-4821 · Kilbrannagh · Summer film", or just the name before the project has a code. */
export function projectTitle(project: { name: string; code?: string | null }): string {
  return project.code ? `${project.code} · ${project.name}` : project.name;
}
