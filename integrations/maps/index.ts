import { TOWNS } from "@/lib/db/seed-crew";
import { milesBetween } from "@/lib/db/seed-helpers";

/**
 * Maps behind an adapter. Place search is live by default through
 * OpenStreetMap data (free, no key): Photon (komoot), which is built for
 * search-as-you-type, with Nominatim as the backup (Nominatim's rules forbid
 * type-ahead, so it only answers when Photon can't). Calls run on the server
 * with a proper User-Agent. With GOOGLE_MAPS_API_KEY set it uses Google
 * Places instead, which knows more golf clubs and venues. Distances are
 * straight-line miles (crew search distance is in miles). MAPS_PROVIDER=mock
 * keeps to the built-in list of towns, and the built-in list answers if the
 * live service can't be reached.
 */
/** A place. `id` is set when it is one of the hub's own saved locations. */
export type Place = { id?: string; name: string; address: string; lat: number; lng: number };

export interface MapsAdapter {
  readonly live: boolean;
  readonly provider: "mock" | "openstreetmap" | "google";
  search(query: string, known: Place[]): Promise<Place[]>;
  /** Best single match for a town or address, for distances. */
  geocode(query: string): Promise<Place | null>;
  miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number;
  directionsUrl(place: { lat: number; lng: number }): string;
}

const directionsUrl = (place: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;

function builtIn(query: string, known: Place[]): Place[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  const towns = Object.entries(TOWNS).map(([name, point]) => ({ name, address: name, lat: point.lat, lng: point.lng }));
  return [...known, ...towns].filter((place) => `${place.name} ${place.address}`.toLowerCase().includes(term)).slice(0, 8);
}

export const mockMaps: MapsAdapter = {
  live: false,
  provider: "mock",
  async search(query, known) {
    return builtIn(query, known);
  },
  async geocode(query) {
    return builtIn(query, [])[0] ?? null;
  },
  miles: milesBetween,
  directionsUrl,
};

/** Merges hub locations first, then live results, without near-duplicates. */
function merge(known: Place[], live: Place[]): Place[] {
  const out = [...known];
  for (const place of live) if (!out.some((row) => row.name.toLowerCase() === place.name.toLowerCase() && milesBetween(row, place) < 1)) out.push(place);
  return out.slice(0, 8);
}

const SITE = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://rooster-hub.vercel.app");
const USER_AGENT = `RoosterHub/1.1 (+${SITE})`;
const HEADERS = { "User-Agent": USER_AGENT, Referer: SITE, "Accept-Language": "en-GB,en" };

type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; housenumber?: string; street?: string; locality?: string; district?: string; city?: string; county?: string; state?: string; postcode?: string; country?: string; countrycode?: string };
};

/** Turns a Photon result into a place with a readable address (exported for tests). */
export function fromPhoton(feature: PhotonFeature): Place | null {
  const p = feature.properties;
  const [lng, lat] = feature.geometry?.coordinates ?? [];
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const parts = [p.name, street, p.locality, p.city ?? p.district, p.county, p.postcode, p.country].filter((part): part is string => Boolean(part && part.trim()));
  const address = parts.filter((part, index) => parts.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === index).join(", ");
  const name = p.name || street || p.city || p.county || address.split(",")[0] || "";
  if (!name) return null;
  return { name, address, lat, lng };
}

async function photonSearch(query: string, limit: number): Promise<Place[]> {
  // Ireland and Great Britain first (bbox), biased towards Dublin.
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=${limit + 4}&lang=en&bbox=-11.0,49.8,2.0,61.0&lat=53.35&lon=-6.26`;
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(4000), next: { revalidate: 60 * 60 * 24 } } as RequestInit);
  if (!response.ok) throw new Error(`Photon answered ${response.status}`);
  const data = (await response.json()) as { features?: PhotonFeature[] };
  const places = (data.features ?? []).filter((row) => ["IE", "GB"].includes(row.properties.countrycode ?? "")).map(fromPhoton).filter((row): row is Place => Boolean(row));
  return places.slice(0, limit);
}

async function nominatimSearch(query: string, limit: number): Promise<Place[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=0&limit=${limit}&countrycodes=ie,gb&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(4000), next: { revalidate: 60 * 60 * 24 } } as RequestInit);
  if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
  const rows = (await response.json()) as { name?: string; display_name: string; lat: string; lon: string }[];
  return rows.map((row) => ({ name: row.name || row.display_name.split(",")[0], address: row.display_name, lat: Number(row.lat), lng: Number(row.lon) }));
}

async function osmSearch(query: string, limit: number): Promise<Place[]> {
  try {
    const places = await photonSearch(query, limit);
    if (places.length) return places;
  } catch (error) {
    console.error("Photon place search failed; trying Nominatim", error);
  }
  return nominatimSearch(query, limit);
}

async function googleSearch(query: string, limit: number, key: string): Promise<Place[]> {
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.location" },
    body: JSON.stringify({ textQuery: query, languageCode: "en-GB", regionCode: "IE", pageSize: limit }),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) {
    console.error("Google Places answered", response.status, await response.text().catch(() => ""));
    return osmSearch(query, limit);
  }
  const data = (await response.json()) as { places?: { displayName?: { text?: string }; formattedAddress?: string; location?: { latitude: number; longitude: number } }[] };
  return (data.places ?? [])
    .filter((place) => place.location)
    .map((place) => ({ name: place.displayName?.text ?? place.formattedAddress ?? query, address: place.formattedAddress ?? "", lat: place.location!.latitude, lng: place.location!.longitude }));
}

function liveMaps(provider: "openstreetmap" | "google", find: (query: string, limit: number) => Promise<Place[]>): MapsAdapter {
  return {
    live: true,
    provider,
    async search(query, known) {
      const local = builtIn(query, known).filter((place) => known.includes(place));
      if (query.trim().length < 2) return local;
      try {
        return merge(local, await find(query, 6));
      } catch (error) {
        console.error(`${provider} search failed; using the built-in places`, error);
        return builtIn(query, known);
      }
    },
    async geocode(query) {
      const town = builtIn(query, [])[0];
      if (town && town.name.toLowerCase() === query.trim().toLowerCase()) return town;
      try {
        return (await find(query, 1))[0] ?? town ?? null;
      } catch {
        return town ?? null;
      }
    },
    miles: milesBetween,
    directionsUrl,
  };
}

export function getMapsAdapter(): MapsAdapter {
  const provider = (process.env.MAPS_PROVIDER ?? "").trim().toLowerCase();
  if (provider === "mock" || process.env.NODE_ENV === "test") return mockMaps;
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (key) return liveMaps("google", (query, limit) => googleSearch(query, limit, key));
  return liveMaps("openstreetmap", osmSearch);
}
