import "server-only";

import { getWeatherAdapter } from "@/integrations/weather";
import type { Hub } from "@/lib/hub";
import { buildDeck, type DeckInput } from "./build";
import type { DeckKind, SlideDeck } from "./model";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Everything the decks need, read as the person asking (so row-level
 * security applies), plus a forecast per shoot day. The budget section is
 * left out whoever asks: these decks go to clients and crew.
 */
export async function loadDeckInput(
  hub: Pick<Hub, "load">,
  projectId: string,
): Promise<DeckInput | null> {
  const [
    projects,
    clients,
    profiles,
    locations,
    decks,
    sections,
    deliverables,
    shots,
    shootDays,
    bookings,
    crew,
    kitBookings,
    equipment,
  ] = await Promise.all([
    hub.load("projects"),
    hub.load("clients"),
    hub.load("profiles").catch(() => []),
    hub.load("locations"),
    hub.load("decks"),
    hub.load("deckSections"),
    hub.load("deliverables"),
    hub.load("shots"),
    hub.load("shootDays"),
    hub.load("crewBookings"),
    hub.load("crew"),
    hub.load("kitBookings"),
    hub.load("equipment"),
  ]);
  const project = projects.find((row) => row.id === projectId);
  if (!project) return null;
  const client = clients.find((row) => row.id === project.clientId) ?? null;
  const producer =
    profiles.find((row) => row.id === project.producerId) ?? null;
  const location =
    locations.find((row) => row.id === project.locationId) ?? null;
  const deck = decks.find((row) => row.projectId === projectId);
  const sectionMap: DeckInput["sections"] = {};
  for (const row of sections.filter(
    (section) =>
      section.projectId === projectId && (!deck || section.deckId === deck.id),
  )) {
    if (row.internalOnly || row.kind === "budget") continue;
    sectionMap[row.kind] = {
      content: row.content,
      status: row.status,
      source: row.source,
      title: row.title,
    };
  }
  const days = shootDays
    .filter((row) => row.projectId === projectId)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weather = getWeatherAdapter();

  const dayInputs = await Promise.all(
    days.map(async (day) => {
      const place =
        locations.find((row) => row.id === day.locationId) ?? location;
      const forecast = await weather
        .forecast(
          {
            name: place?.name ?? day.location,
            lat: place?.lat ?? 53.35,
            lng: place?.lng ?? -6.26,
          },
          day.date,
          today(),
        )
        .catch(() => null);
      const dayCrew = [
        ...new Map(
          bookings
            .filter(
              (row) =>
                row.shootDayId === day.id &&
                row.status === "confirmed" &&
                !row.backup,
            )
            .map((row) => [row.crewId, row] as const),
        ).values(),
      ].map((row) => {
        const member = crew.find((person) => person.id === row.crewId);
        return {
          role: row.role,
          name: member?.name ?? "Crew",
          phone: member?.phone ?? null,
        };
      });
      const kit = [
        ...new Map(
          kitBookings
            .filter((row) => row.shootDayId === day.id)
            .map((row) => equipment.find((item) => item.id === row.equipmentId))
            .filter((item) => item !== undefined)
            .map(
              (item) =>
                [
                  item.id,
                  { name: item.name, category: item.category },
                ] as const,
            ),
        ).values(),
      ];
      return { ...day, location_: place, forecast, crew: dayCrew, kit };
    }),
  );

  const code = (project as { code?: string | null }).code ?? null;
  return {
    project: { ...project, code },
    client: client ? { name: client.name, brandKit: client.brandKit } : null,
    producer: producer
      ? {
          fullName: producer.fullName,
          phone: producer.phone,
          email: producer.email,
        }
      : null,
    location,
    sections: sectionMap,
    deliverables: deliverables
      .filter((row) => row.projectId === projectId)
      .sort((a, b) => a.due.localeCompare(b.due)),
    shots: shots
      .filter((row) => row.projectId === projectId)
      .sort((a, b) => a.number - b.number),
    shootDays: dayInputs,
  };
}

export async function loadSlideDeck(
  hub: Pick<Hub, "load">,
  projectId: string,
  kind: DeckKind,
): Promise<SlideDeck | null> {
  const input = await loadDeckInput(hub, projectId);
  return input ? buildDeck(kind, input) : null;
}
