import { readFileSync } from "node:fs";

import PizZip from "pizzip";
import { describe, expect, it } from "vitest";

import { BLANK, fillRelease, isReleaseKind, RELEASE_KINDS, RELEASES, releaseData, releaseFileName } from "@/lib/production/release-forms";

const text = (docx: Uint8Array) => {
  const zip = new PizZip(docx);
  return Object.keys(zip.files)
    .filter((name) => /^word\/(document|footer\d*)\.xml$/.test(name))
    .map((name) => zip.file(name)!.asText().replace(/<[^>]+>/g, ""))
    .join("\n");
};

describe("release forms", () => {
  for (const kind of RELEASE_KINDS) {
    const template = new Uint8Array(readFileSync(`public/templates/${RELEASES[kind].file}.docx`));

    it(`fills the ${kind} release with the shoot's details`, () => {
      const out = text(fillRelease(template, { project: "Kilbrannagh Summer", client: "Kilbrannagh G&CC", dates: ["2027-01-13", "2027-01-12"], location: "Kilbrannagh G&CC", address: "Kilbrannagh, Co. Wicklow" }));
      expect(out).toContain("Kilbrannagh Summer");
      expect(out).toContain("Kilbrannagh G&amp;CC");
      expect(out).toContain("12/01/2027, 13/01/2027");
      expect(out).not.toContain("{{");
      expect(out).toContain("MAVERICK SOCIAL");
      expect(out).toContain("CHECK BEFORE USE");
    });

    it(`leaves lines to write on in the blank ${kind} release`, () => {
      const out = text(fillRelease(template, null));
      expect(out).not.toContain("{{");
      expect(out).toContain(BLANK);
    });

    it(`never mentions rates or budgets in the ${kind} release`, () => {
      expect(text(template)).not.toMatch(/day rate|budget|margin/i);
    });
  }

  it("writes lines for anything missing", () => {
    expect(releaseData({ project: "Shoot", dates: [] })).toMatchObject({ Project: "Shoot", Client: BLANK, "Shoot date": BLANK, Address: BLANK });
  });

  it("names files after the project", () => {
    expect(releaseFileName("talent", "Kilbrannagh Summer · Brand film")).toBe("talent-release-kilbrannagh-summer-brand-film.docx");
    expect(releaseFileName("location")).toBe("location-release.docx");
    expect(isReleaseKind("talent")).toBe(true);
    expect(isReleaseKind("crew")).toBe(false);
  });
});
