import "server-only";

import { z } from "zod";

import type { MapsAdapter } from "@/integrations/maps";
import { extractJson, generateLive } from "@/lib/ai/router";
import { WEB_CREW } from "@/lib/db/seed-crew";

/**
 * The web half of the crew finder. With XAI_API_KEY set, Grok searches the
 * public web (portfolio sites, crew directories, LinkedIn, Vimeo) for
 * freelancers in each role near the location and returns who it found with
 * the page it found them on. Without a key it uses the built-in examples.
 * Contact details are only kept when they are published on that page.
 */
export type WebCandidate = {
  name: string;
  role: string;
  town: string;
  lat: number;
  lng: number;
  url: string;
  experience: string;
  email: string | null;
  phone: string | null;
};

const candidateSchema = z.object({
  name: z.string().min(2).max(120),
  role: z.string().max(80).optional(),
  town: z.string().max(120).optional().default(""),
  url: z.string().url(),
  experience: z.string().max(400).optional().default(""),
  email: z.string().email().nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
});

export async function findCrewOnWeb(opts: {
  roles: string[];
  centreName: string;
  centre: { lat: number; lng: number };
  radiusMiles: number;
  exclude: string[];
  maps: MapsAdapter;
  system: string;
  model: string;
}): Promise<{ candidates: WebCandidate[]; tokens: number; live: boolean }> {
  const fallback = () =>
    WEB_CREW.filter((person) => opts.roles.some((role) => person.role.toLowerCase().includes(role.toLowerCase()) || role.toLowerCase().includes(person.role.toLowerCase())))
      .filter((person) => !opts.exclude.includes(person.name))
      .map((person) => ({ ...person, email: null, phone: null }));

  const result = await generateLive({
    model: opts.model,
    webSearch: true,
    maxOutputTokens: 4000,
    system: `${opts.system}\n\nYou are searching the public web. Only list real people you found on a real page, with that page's URL. Never invent names, links or contact details. Return JSON only.`,
    prompt: `Find freelance ${opts.roles.join(", ")} based within about ${opts.radiusMiles} miles of ${opts.centreName} (Ireland or the UK) who could work on a high-end social video shoot (golf, sport and hospitality).
Up to 4 people per role. Prefer people with a portfolio, showreel or crew directory listing. Skip these people, who are already in our database: ${opts.exclude.slice(0, 60).join(", ") || "none"}.

Reply with a JSON array, nothing else:
[{"name": "...", "role": "one of: ${opts.roles.join(" | ")}", "town": "where they are based", "url": "page you found them on", "experience": "one line on relevant work", "email": "only if published on that page, else null", "phone": "only if published, else null"}]`,
  });
  if (!result) return { candidates: fallback(), tokens: 0, live: false };

  const parsed = z.array(z.unknown()).safeParse(extractJson(result.text));
  const rows = parsed.success ? parsed.data.map((row) => candidateSchema.safeParse(row)).filter((row) => row.success).map((row) => row.data) : [];
  const candidates: WebCandidate[] = [];
  for (const row of rows.slice(0, 4 * opts.roles.length)) {
    if (opts.exclude.some((name) => name.toLowerCase() === row.name.toLowerCase())) continue;
    const place = row.town ? await opts.maps.geocode(row.town) : null;
    candidates.push({
      name: row.name,
      role: opts.roles.find((role) => row.role?.toLowerCase().includes(role.toLowerCase())) ?? row.role ?? opts.roles[0],
      town: row.town || "Unknown",
      lat: place?.lat ?? Number.NaN,
      lng: place?.lng ?? Number.NaN,
      url: row.url,
      experience: row.experience || "See their page",
      email: row.email ?? null,
      phone: row.phone ?? null,
    });
  }
  return { candidates, tokens: result.tokens, live: true };
}
