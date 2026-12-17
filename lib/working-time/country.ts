import type { JurisdictionCode } from "./rules";

/**
 * Works out which country's working time rules apply from the shoot's
 * location: first from the address text, then from the coordinates.
 * Rooster is based in Ireland, so when nothing gives it away we use Ireland
 * and say so.
 */

export type Detected = { code: JurisdictionCode; how: "address" | "coordinates" | "default" };

const NI_COUNTIES = /\b(co\.?|county)\s+(antrim|armagh|down|fermanagh|londonderry|derry|tyrone)\b/i;
const NI_WORDS = /\bnorthern ireland\b|\bbelfast\b|\b(?:BT)\d{1,2}\s?\d[A-Z]{2}\b/i;
const GB_WORDS = /\b(england|scotland|wales|united kingdom|great britain)\b|,\s*uk\b|\buk\s*$/i;
// A UK postcode such as "SW1A 1AA" or "M1 1AE" (BT postcodes are handled above).
const UK_POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s+\d[A-Z]{2}\b/;
// An Eircode such as "D02 X285" or "A98 C2K4".
const EIRCODE = /\b[AC-FHKNPRTV-Y]\d{2}\s?[AC-FHKNPRTV-Y\d]{4}\b|\bD6W\s?[AC-FHKNPRTV-Y\d]{4}\b/i;
const IE_WORDS = /\b(ireland|éire|eire)\b|\b(co\.?|county)\s+[a-z]+/i;
const EU_WORDS =
  /\b(france|spain|españa|portugal|italy|italia|germany|deutschland|netherlands|belgium|luxembourg|austria|denmark|sweden|finland|poland|czechia|czech republic|slovakia|slovenia|croatia|hungary|romania|bulgaria|greece|cyprus|malta|estonia|latvia|lithuania)\b/i;

/** A rough outline of Northern Ireland (lat, lng), good enough to tell it from Donegal, Monaghan and Louth. */
const NI_OUTLINE: [number, number][] = [
  [55.31, -6.95],
  [55.25, -6.1],
  [54.95, -5.7],
  [54.6, -5.45],
  [54.25, -5.55],
  [54.04, -6.08],
  [54.06, -6.3],
  [54.1, -6.65],
  [54.24, -6.95],
  [54.38, -7.05],
  [54.15, -7.45],
  [54.2, -7.9],
  [54.45, -8.18],
  [54.62, -7.85],
  [54.85, -7.45],
  [55.05, -7.32],
  [55.17, -7.05],
];

function inside([lat, lng]: [number, number], outline: [number, number][]): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ay, ax] = outline[i];
    const [by, bx] = outline[j];
    if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

export function fromCoordinates(lat: number | null | undefined, lng: number | null | undefined): JurisdictionCode | null {
  if (typeof lat !== "number" || typeof lng !== "number" || (lat === 0 && lng === 0)) return null;
  const onIsland = lat >= 51.3 && lat <= 55.45 && lng >= -10.7 && lng <= -5.4;
  if (onIsland) return inside([lat, lng], NI_OUTLINE) ? "NI" : "IE";
  if (lat >= 49.8 && lat <= 61 && lng >= -8.7 && lng <= 1.9) return "GB";
  if (lat >= 34 && lat <= 71 && lng >= -25 && lng <= 35) return "EU";
  return null;
}

export function fromText(text: string): JurisdictionCode | null {
  if (!text.trim()) return null;
  if (NI_WORDS.test(text) || NI_COUNTIES.test(text)) return "NI";
  if (EIRCODE.test(text) || /\b(ireland|éire|eire)\b/i.test(text)) return "IE";
  if (GB_WORDS.test(text) || UK_POSTCODE.test(text)) return "GB";
  if (EU_WORDS.test(text)) return "EU";
  if (IE_WORDS.test(text)) return "IE";
  return null;
}

export function detectJurisdiction(place: { address?: string | null; name?: string | null; lat?: number | null; lng?: number | null } | null, fallbackText = ""): Detected {
  const text = [place?.address, place?.name, fallbackText].filter(Boolean).join(", ");
  const byText = fromText(text);
  if (byText) return { code: byText, how: "address" };
  const byPoint = fromCoordinates(place?.lat, place?.lng);
  if (byPoint) return { code: byPoint, how: "coordinates" };
  return { code: "IE", how: "default" };
}
