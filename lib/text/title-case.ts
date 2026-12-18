/**
 * Title case for names, projects and tasks (Aidan, 18/12/2026), so lists
 * read consistently: "Kilbrannagh · Summer Membership Film".
 *
 * - Small words (a, and, of, the…) stay lower case unless they start the
 *   name or follow "·", ":", "-" or "(".
 * - A word that already has a capital after its first letter, or a digit,
 *   is left alone: M26-4821, Frame.io, iPhone, 9:16, x8, McCann, PDFs.
 * - Hyphenated words are cased per part: pro-am → Pro-Am.
 */
const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "into", "nor", "of", "on", "or", "per", "the", "to", "vs", "via", "with"]);

function capitalise(part: string): string {
  const match = part.match(/^([^\p{L}]*)(\p{L})(.*)$/u);
  if (!match) return part;
  return `${match[1]}${match[2].toUpperCase()}${match[3]}`;
}

function leaveAlone(word: string): boolean {
  const letters = word.replace(/^[^\p{L}\d]+/u, "");
  return /\d/.test(letters) || /\p{Lu}/u.test(letters.slice(1)) || /\.\p{L}/u.test(letters) || /^(www\.|https?:|@)/i.test(letters);
}

export function toTitleCase(value: string): string {
  const tokens = value.split(/(\s+)/);
  let startOfPhrase = true;
  return tokens
    .map((token) => {
      if (/^\s+$/.test(token) || token === "") return token;
      if (/^[·:|–—-]$/.test(token)) {
        startOfPhrase = true;
        return token;
      }
      const bare = token.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").toLowerCase();
      let out: string;
      if (leaveAlone(token)) out = token;
      else if (!startOfPhrase && SMALL.has(bare) && !token.startsWith("(")) out = token;
      else out = token.split("-").map((part) => (leaveAlone(part) ? part : capitalise(part))).join("-");
      startOfPhrase = /[:(]$/.test(token);
      return out;
    })
    .join("");
}

/** The fields kept in title case, by table. */
export const TITLE_CASE_FIELDS: Partial<Record<string, readonly string[]>> = {
  profiles: ["fullName"],
  clients: ["name"],
  contacts: ["name"],
  leads: ["name"],
  crew: ["name"],
  suppliers: ["name"],
  locations: ["name"],
  projects: ["name"],
  tasks: ["title"],
  deliverables: ["title"],
};

/** The same row or patch with its title-case fields tidied. Other fields untouched. */
export function titleCaseFields<T extends Record<string, unknown>>(table: string, row: T): T {
  const fields = TITLE_CASE_FIELDS[table];
  if (!fields) return row;
  let out: T | null = null;
  for (const field of fields) {
    const value = row[field];
    if (typeof value !== "string") continue;
    const cased = toTitleCase(value);
    if (cased !== value) {
      out ??= { ...row };
      (out as Record<string, unknown>)[field] = cased;
    }
  }
  return out ?? row;
}
