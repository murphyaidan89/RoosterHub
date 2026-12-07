import { TOWNS } from "@/lib/db/seed-crew";
import { milesBetween } from "@/lib/db/seed-helpers";

/**
 * Maps behind an adapter. The mock geocodes known towns and golf clubs and
 * measures straight-line miles (crew search distance is in miles). With
 * GOOGLE_MAPS_API_KEY set, Places and Distance Matrix plug in here.
 */
export type Place = { name: string; address: string; lat: number; lng: number };

export interface MapsAdapter {
  readonly live: boolean;
  search(query: string, known: Place[]): Promise<Place[]>;
  miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number;
  directionsUrl(place: { lat: number; lng: number }): string;
}

export const mockMaps: MapsAdapter = {
  live: false,
  async search(query, known) {
    const term = query.trim().toLowerCase();
    if (!term) return [];
    const towns = Object.entries(TOWNS).map(([name, point]) => ({ name, address: name, lat: point.lat, lng: point.lng }));
    return [...known, ...towns].filter((place) => `${place.name} ${place.address}`.toLowerCase().includes(term)).slice(0, 8);
  },
  miles: milesBetween,
  directionsUrl: (place) => `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`,
};

export function getMapsAdapter(): MapsAdapter {
  return mockMaps;
}
