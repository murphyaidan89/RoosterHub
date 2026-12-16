import "server-only";

import { getMapsAdapter } from "@/integrations/maps";

/**
 * Records with a place (locations, crew) need real coordinates for maps,
 * weather and crew distances. When a record is saved with an address or town
 * but no coordinates (typed by hand, quick-added by name, synced in), this
 * looks the place up so it never sits at 0,0.
 */
const PLACES: Record<string, { text: string[]; lat: string; lng: string }> = {
  locations: { text: ["address", "name"], lat: "lat", lng: "lng" },
  crew: { text: ["baseTown"], lat: "lat", lng: "lng" },
};

const blank = (value: unknown) => value === undefined || value === null || value === 0 || Number.isNaN(value);

export async function withCoordinates(table: string, values: Record<string, unknown>, mode: "create" | "update"): Promise<Record<string, unknown>> {
  const spec = PLACES[table];
  if (!spec) return values;
  const hasPoint = !blank(values[spec.lat]) || !blank(values[spec.lng]);
  if (hasPoint) return values;
  // On an update, only look up when the place text itself changed.
  if (mode === "update" && !spec.text.some((key) => typeof values[key] === "string" && (values[key] as string).trim())) return values;
  const maps = getMapsAdapter();
  for (const key of spec.text) {
    const text = typeof values[key] === "string" ? (values[key] as string).trim() : "";
    if (!text) continue;
    try {
      const found = await maps.geocode(text);
      if (found) return { ...values, [spec.lat]: found.lat, [spec.lng]: found.lng, ...(table === "locations" && !values.address && found.address ? { address: found.address } : {}) };
    } catch (error) {
      console.error("Couldn't look up coordinates for", table, error);
    }
  }
  return values;
}
