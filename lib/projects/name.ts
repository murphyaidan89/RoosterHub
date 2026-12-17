/**
 * Project names lead with a short form of the client's name, e.g.
 * "Kilbrannagh · Summer membership film". The short form drops a leading
 * "The" and trailing words like "Golf & Country Club" or "Hotel", so
 * "The K Club" becomes "K Club", not "The".
 */
const TRAILING = /\s+(golf\s*(?:&|and)\s*country\s+club|golf\s+(?:club|resort|links)|country\s+club|hotel\s*(?:&|and)\s*spa|hotel|resort|golf)$/i;

export function clientShortName(clientName: string): string {
  const trimmed = clientName.trim();
  const withoutThe = trimmed.replace(/^the\s+/i, "");
  const short = withoutThe.replace(TRAILING, "").trim();
  return short || withoutThe || trimmed;
}

/** "Short client · Project", unless the project name already names the client. */
export function projectDisplayName(clientName: string, projectName: string): string {
  const name = projectName.trim();
  const short = clientShortName(clientName);
  const lower = name.toLowerCase();
  if (lower.startsWith(`${short.toLowerCase()} ·`) || lower.includes(short.toLowerCase()) || lower.includes(clientName.trim().toLowerCase())) return name;
  return `${short} · ${name}`;
}
