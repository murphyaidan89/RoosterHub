import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";

import { formatDate } from "@/lib/dates";
import type { CallSheetInput } from "./call-sheet";

/**
 * Fills a Word (.docx) call sheet template with a shoot day's details.
 *
 * The template is the team's own document, in their own layout and style,
 * with {{placeholders}} where details go: {{Call time}}, {{Location}} and so
 * on (FIELD_GUIDE lists them; case, spaces and underscores don't matter).
 * Any placeholder the hub doesn't know, such as {{Dress code}}, is written by
 * the AI from the shoot's details. Like the plain call sheet, it never
 * includes rates, budgets or internal notes (CLAUDE.md rule 1).
 */

export const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** "Call time", "call_time" and "CallTime" are all the same field. */
export function normaliseTag(tag: string): string {
  return tag
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}

/** What each placeholder fills in, for the help on the templates page. */
export const FIELD_GUIDE: { tag: string; fills: string }[] = [
  { tag: "Project", fills: "Project name" },
  { tag: "Client", fills: "Client name" },
  { tag: "Date", fills: "Shoot date, DD/MM/YYYY" },
  { tag: "Day", fills: "Shoot day number" },
  { tag: "Version", fills: "Call sheet version" },
  { tag: "Call time", fills: "Crew call" },
  { tag: "First shot", fills: "First shot time" },
  { tag: "Lunch", fills: "Lunch time" },
  { tag: "Wrap", fills: "Estimated wrap" },
  { tag: "Location", fills: "Location name" },
  { tag: "Address", fills: "Location address" },
  { tag: "Map link", fills: "Google Maps link" },
  { tag: "what3words", fills: "what3words address" },
  { tag: "Parking", fills: "Parking notes" },
  { tag: "Report to", fills: "Where to report on arrival" },
  { tag: "Site contact", fills: "Site contact name and phone" },
  { tag: "Site rules", fills: "Site rules" },
  { tag: "Nearest A&E", fills: "Nearest hospital emergency department" },
  { tag: "Weather", fills: "Forecast summary" },
  { tag: "Sunrise", fills: "Sunrise" },
  { tag: "Sunset", fills: "Sunset" },
  { tag: "Golden hour", fills: "Golden hour" },
  { tag: "Running order", fills: "The running order, one line per item" },
  { tag: "Crew", fills: "Crew list, one line each: role, name, phone" },
  { tag: "Producer", fills: "Producer on the day" },
  { tag: "Producer phone", fills: "Producer's phone" },
  { tag: "Notes", fills: "Safety and on-the-day notes (AI-drafted when AI is connected)" },
];

/** Table rows that repeat: {{#Crew table}}{{Role}} {{Name}} {{Phone}}{{/Crew table}}. */
export const LOOP_GUIDE = [
  { loop: "Crew table", fields: ["Role", "Name", "Phone", "Email", "Call"] },
  { loop: "Schedule", fields: ["Time", "Item", "Props"] },
  { loop: "Kit table", fields: ["Kit", "Type", "Brought by"] },
  { loop: "Wardrobe table", fields: ["Who", "Wardrobe"] },
];

/** Row loops the AI writes (the hub has no data for them), with their fields. */
export const AI_LOOPS: Record<string, string[]> = { wardrobetable: ["Who", "Wardrobe"] };

/** A picture in the template whose Alt Text (description) is this gets the location map. */
export const MAP_IMAGE_ALT = "Location map";

const LOOP_FIELDS = new Set(LOOP_GUIDE.flatMap((loop) => [normaliseTag(loop.loop), ...loop.fields.map(normaliseTag)]));
const KNOWN = new Set([...FIELD_GUIDE.map((field) => normaliseTag(field.tag)), "safety", "safetynotes", "shootdate", "time", "calltimes"]);

export type TemplateData = Record<string, unknown>;

/** The hub's details for one shoot day, keyed by normalised placeholder name. */
export function templateData(input: CallSheetInput): TemplateData {
  const { shoot, location, forecast } = input;
  const crewLines = input.crew.map(({ booking, member }) => `${booking.role}: ${member?.name ?? "TBC"}${member?.phone ? `, ${member.phone}` : ""}`);
  const notes = input.notes?.trim() ?? "";
  const data: Record<string, string> = {
    project: input.project?.name ?? "Shoot",
    client: input.clientName ?? "",
    date: formatDate(shoot.date),
    day: String(shoot.dayNumber),
    version: String(input.version),
    calltime: shoot.callTime,
    firstshot: shoot.firstShot ?? "",
    lunch: shoot.lunch ?? "",
    wrap: shoot.wrapTime ?? "",
    location: location?.name ?? shoot.location,
    address: location?.address ?? "",
    maplink: location ? `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}` : "",
    what3words: location?.what3words ? `///${location.what3words.replace(/^\/+/, "")}` : "",
    parking: location?.parking ?? "",
    reportto: location?.reportTo ?? "",
    sitecontact: location?.contactName ? `${location.contactName}${location.contactPhone ? `, ${location.contactPhone}` : ""}` : "",
    siterules: location?.rules ?? "",
    nearestaande: location?.nearestAe ?? input.nearestAe ?? "",
    weather: forecast ? `${forecast.summary}, ${forecast.tempC}°C, rain ${forecast.rainPct}%, wind ${forecast.windMph} mph` : "Check the forecast the day before.",
    sunrise: forecast?.sunrise ?? "",
    sunset: forecast?.sunset ?? "",
    goldenhour: forecast?.goldenHour ?? "",
    runningorder: shoot.runningOrder.length ? shoot.runningOrder.map((item) => `${item.time}  ${item.item}`).join("\n") : "To follow.",
    crew: crewLines.length ? crewLines.join("\n") : "To be confirmed.",
    producer: input.producer?.fullName ?? "",
    producerphone: input.producer?.phone ?? "",
    notes,
  };
  data.safety = notes;
  data.safetynotes = notes;
  data.shootdate = data.date;
  data.time = data.calltime;
  data.calltimes = data.calltime;
  return {
    ...data,
    crewtable: input.crew.map(({ booking, member }) => ({ role: booking.role, name: member?.name ?? "TBC", phone: member?.phone ?? "", email: member?.email ?? "", call: shoot.callTime })),
    schedule: shoot.runningOrder.map((item) => ({ time: item.time, item: item.item, props: item.props ?? "" })),
    kittable: (input.kit ?? []).map((k) => ({ kit: k.name, type: k.category ? k.category[0].toUpperCase() + k.category.slice(1) : "", broughtby: k.broughtBy ?? "" })),
  };
}

export class TemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateError";
  }
}

const parser = (tag: string) => ({
  get(scope: unknown) {
    if (tag === ".") return scope;
    if (!scope || typeof scope !== "object") return undefined;
    return (scope as Record<string, unknown>)[normaliseTag(tag)];
  },
});

function open(docx: Uint8Array): Docxtemplater {
  let zip: PizZip;
  try {
    zip = new PizZip(docx);
  } catch {
    throw new TemplateError("That file isn't a Word document. Save it as .docx (in Google Docs: File → Download → Microsoft Word).");
  }
  try {
    return new Docxtemplater(zip, {
      delimiters: { start: "{{", end: "}}" },
      paragraphLoop: true,
      linebreaks: true,
      parser,
      nullGetter: () => "",
    });
  } catch (error) {
    const first = (error as { properties?: { errors?: { properties?: { explanation?: string } }[] } }).properties?.errors?.[0]?.properties?.explanation;
    throw new TemplateError(`The template has a placeholder problem${first ? `: ${first}` : ""}. Check every {{ has a matching }}.`);
  }
}

/** Every simple {{placeholder}} in the document, headers and footers, as written (first spelling wins). */
export function templateTags(docx: Uint8Array): string[] {
  const doc = open(docx);
  const zip = doc.getZip();
  const parts = Object.keys(zip.files).filter((name) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(name));
  const seen = new Map<string, string>();
  for (const part of parts) {
    let text = "";
    try {
      text = doc.getFullText(part);
    } catch {
      continue;
    }
    for (const match of text.matchAll(/{{\s*([#/^]?)\s*([^{}#/^][^{}]*?)\s*}}/g)) {
      const name = match[2].trim();
      const key = normaliseTag(name);
      if (!key || seen.has(key)) continue;
      seen.set(key, match[1] ? `#${name}` : name);
    }
  }
  return [...seen.values()];
}

/** Placeholders the hub has no data for, which the AI writes (AI loops are listed with their #). */
export function unknownTags(tags: string[]): string[] {
  return tags.filter((tag) => {
    const key = normaliseTag(tag);
    if (tag.startsWith("#")) return key in AI_LOOPS;
    return !KNOWN.has(key) && !LOOP_FIELDS.has(key);
  });
}

/** True when the template has a picture with the "Location map" Alt Text. */
export function hasMapPicture(docx: Uint8Array): boolean {
  try {
    return /<wp:docPr[^>]*descr="Location map"/i.test(new PizZip(docx).file("word/document.xml")?.asText() ?? "");
  } catch {
    return false;
  }
}

/**
 * Swaps the picture whose Alt Text is `alt` for new PNG bytes. The frame
 * keeps the template's size, so the new image should have the same shape.
 */
export function replaceImage(zip: PizZip, alt: string, png: Uint8Array): boolean {
  const xml = zip.file("word/document.xml")?.asText();
  const rels = zip.file("word/_rels/document.xml.rels")?.asText();
  if (!xml || !rels) return false;
  const escaped = alt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const drawing = xml.match(new RegExp(`<wp:docPr[^>]*descr="${escaped}"[^>]*/?>[\\s\\S]*?r:embed="([^"]+)"`, "i"));
  if (!drawing) return false;
  const target = rels.match(new RegExp(`<Relationship[^>]*Id="${drawing[1]}"[^>]*Target="([^"]+)"`))?.[1]
    ?? rels.match(new RegExp(`<Relationship[^>]*Target="([^"]+)"[^>]*Id="${drawing[1]}"`))?.[1];
  if (!target || !/\.png$/i.test(target)) return false;
  zip.file(`word/${target.replace(/^\/?word\//, "").replace(/^\.\//, "")}`, png);
  return true;
}

/**
 * The filled Word file. `extra` holds the AI's values for unknown placeholders,
 * keyed as written (an array of rows for an AI loop). `mapPng` replaces the
 * picture whose Alt Text is "Location map".
 */
export function fillTemplate(docx: Uint8Array, data: TemplateData, extra: Record<string, string | Record<string, string>[]> = {}, mapPng?: Uint8Array | null): Uint8Array {
  const doc = open(docx);
  if (mapPng) replaceImage(doc.getZip(), MAP_IMAGE_ALT, mapPng);
  const merged: TemplateData = { ...data };
  for (const [tag, value] of Object.entries(extra)) {
    const key = normaliseTag(tag);
    if (!key || key in data) continue;
    merged[key] = Array.isArray(value)
      ? value.map((row) => Object.fromEntries(Object.entries(row).map(([field, text]) => [normaliseTag(field), text])))
      : value;
  }
  try {
    doc.render(merged);
  } catch {
    throw new TemplateError("The template couldn't be filled. Check the loops: every {{#Crew table}} needs a {{/Crew table}}.");
  }
  return doc.toUint8Array();
}
