"use server";

import { z } from "zod";

import { getMapsAdapter, type Place } from "@/integrations/maps";
import { getWeatherAdapter, type DayForecast } from "@/integrations/weather";
import { currentActor } from "@/lib/auth/actor";
import { getStore } from "@/lib/db";

/**
 * Place search and weather previews for every location field in the hub
 * (components/places). Both run on the server, so the services see a proper
 * User-Agent and no keys reach the browser.
 */
export async function searchPlaces(query: string): Promise<Place[]> {
  const text = z.string().max(200).parse(query).trim();
  const { actor } = await currentActor();
  if (!text) return [];
  const locations = await getStore().list(actor.viewer, "locations");
  const known = locations.map((row) => ({ id: row.id, name: row.name, address: row.address, lat: row.lat, lng: row.lng })).filter((row) => row.lat !== 0 || row.lng !== 0);
  return getMapsAdapter().search(text, known);
}

const previewSchema = z.object({
  place: z.object({ name: z.string().max(300), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(12),
});

/** Weather for the chosen place on each date: a forecast up to 16 days out, typical weather after that. */
export async function previewWeather(input: z.input<typeof previewSchema>): Promise<DayForecast[]> {
  const { place, dates } = previewSchema.parse(input);
  await currentActor();
  const today = new Date().toISOString().slice(0, 10);
  const weather = getWeatherAdapter();
  return Promise.all([...new Set(dates)].sort().map((date) => weather.forecast(place, date, today)));
}
