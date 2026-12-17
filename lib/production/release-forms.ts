import { readFile } from "node:fs/promises";
import path from "node:path";

import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";

import { formatDate } from "@/lib/dates";

/**
 * Generic talent and location release forms in Maverick Social's brand
 * (made by scripts/make-release-templates.py). They're templates for the
 * solicitor to check, not legal advice. From a project or shoot day the hub
 * fills in the project, client, dates and location; from Knowledge &
 * templates those spots are left as lines to write on. Releases never carry
 * rates, budgets or internal notes.
 */

export const RELEASE_KINDS = ["talent", "location"] as const;
export type ReleaseKind = (typeof RELEASE_KINDS)[number];

export const RELEASES: Record<ReleaseKind, { title: string; description: string; file: string }> = {
  talent: {
    title: "Talent release",
    description: "Consent to film and use a contributor's image, voice and performance, with GDPR wording for Ireland and the EU.",
    file: "maverick-talent-release",
  },
  location: {
    title: "Location release",
    description: "Permission from a property owner to film there and use the footage, with access, fee, insurance and damage terms.",
    file: "maverick-location-release",
  },
};

export function isReleaseKind(value: string): value is ReleaseKind {
  return (RELEASE_KINDS as readonly string[]).includes(value);
}

/** A line to write on, wherever the hub has nothing to fill in. */
export const BLANK = "_".repeat(34);

export type ReleaseDetails = {
  project?: string | null;
  client?: string | null;
  /** ISO dates (YYYY-MM-DD) of the shoot days. */
  dates?: string[];
  location?: string | null;
  address?: string | null;
};

export function releaseData(details: ReleaseDetails | null): Record<string, string> {
  const value = (text: string | null | undefined) => (text && text.trim() ? text.trim() : BLANK);
  const dates = [...new Set(details?.dates ?? [])].sort().map((date) => formatDate(date));
  return {
    Project: value(details?.project),
    Client: value(details?.client),
    "Shoot date": dates.length ? dates.join(", ") : BLANK,
    Location: value(details?.location),
    Address: value(details?.address),
  };
}

/** The filled Word file. */
export function fillRelease(template: Uint8Array, details: ReleaseDetails | null): Uint8Array {
  const doc = new Docxtemplater(new PizZip(template), {
    delimiters: { start: "{{", end: "}}" },
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => BLANK,
  });
  doc.render(releaseData(details));
  return doc.getZip().generate({ type: "uint8array", compression: "DEFLATE" });
}

export async function releaseTemplate(kind: ReleaseKind): Promise<Uint8Array> {
  return new Uint8Array(await readFile(path.join(process.cwd(), "public", "templates", `${RELEASES[kind].file}.docx`)));
}

/** "talent-release-kilbrannagh-summer.docx" */
export function releaseFileName(kind: ReleaseKind, project?: string | null): string {
  const slug = (project ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${kind}-release${slug ? `-${slug}` : ""}.docx`;
}
