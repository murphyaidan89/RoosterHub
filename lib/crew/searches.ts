import "server-only";

import type { SearchData } from "@/components/crew/crew-search";
import type { Hub } from "@/lib/hub";

export async function loadSearches(hub: Hub, projectId: string | null): Promise<SearchData[]> {
  const [searches, results] = await Promise.all([hub.load("crewSearches"), hub.load("crewSearchResults")]);
  return searches
    .filter((row) => projectId === null || row.projectId === projectId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((row) => ({
      id: row.id,
      centreName: row.centreName,
      radiusMiles: row.radiusMiles,
      roles: row.roles,
      dates: row.dates,
      summary: row.summary,
      createdAt: row.createdAt,
      results: results
        .filter((result) => result.searchId === row.id)
        .map((result) => ({
          id: result.id,
          name: result.name,
          role: result.role,
          baseTown: result.baseTown,
          distanceMiles: result.distanceMiles,
          inDatabase: result.inDatabase,
          availability: result.availability,
          experience: result.experience,
          workedWithUs: result.workedWithUs,
          sourceUrl: result.sourceUrl,
          portfolioUrl: result.portfolioUrl,
          rank: result.rank,
          note: result.note,
          flags: result.flags,
          action: result.action,
        })),
    }));
}
