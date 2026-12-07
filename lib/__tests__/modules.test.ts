import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { countByPhase, featuresForRole, parseBuildPlan, parseModuleMarkdown } from "@/lib/modules/parse";
import { CLIENT_PORTAL, CREW_PORTAL, SECTIONS } from "@/lib/nav/sections";

const docs = path.join(process.cwd(), "docs");
const moduleFiles = readdirSync(path.join(docs, "modules")).filter((file) => file.endsWith(".md"));
const modules = new Map(
  moduleFiles.map((file) => {
    const id = file.replace(/\.md$/, "");
    return [id, parseModuleMarkdown(id, readFileSync(path.join(docs, "modules", file), "utf8"))];
  }),
);

/** Rows of the table in docs/sitemap-index.md: file → [features, MVP]. */
function sitemapIndex() {
  const rows = readFileSync(path.join(docs, "sitemap-index.md"), "utf8")
    .split("\n")
    .filter((line) => line.includes("modules/"));
  return rows.map((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    return { file: cells[2].replace("modules/", "").replace(".md", ""), features: Number(cells[3]), mvp: Number(cells[4]) };
  });
}

describe("module specs", () => {
  it("parses every module file", () => {
    expect(modules.size).toBe(19);
    for (const doc of modules.values()) {
      expect(doc.title.length).toBeGreaterThan(0);
      expect(doc.features.length).toBeGreaterThan(0);
    }
  });

  it("matches the feature and MVP counts in docs/sitemap-index.md", () => {
    const index = sitemapIndex();
    expect(index).toHaveLength(19);
    for (const row of index) {
      const doc = modules.get(row.file);
      expect(doc, row.file).toBeDefined();
      expect(doc!.features, row.file).toHaveLength(row.features);
      expect(countByPhase(doc!.features).MVP, row.file).toBe(row.mvp);
    }
  });

  it("gives every feature at least one role", () => {
    for (const doc of modules.values()) {
      for (const feature of doc.features) {
        expect(feature.roles.length, `${doc.id}: ${feature.feature}`).toBeGreaterThan(0);
      }
    }
  });

  it("never lists the rate card or margins for an employee", () => {
    const sales = modules.get("04-clients-sales-crm")!;
    const employeeFeatures = featuresForRole(sales, "employee").map((feature) => feature.feature);
    expect(employeeFeatures).not.toContain("Rate card");
    expect(employeeFeatures).not.toContain("Estimate builder");
    const reports = featuresForRole(modules.get("11-reports")!, "employee").map((feature) => feature.feature);
    expect(reports).not.toContain("Profitability");
  });
});

describe("navigation covers the whole sitemap", () => {
  it("has a page for every module", () => {
    const covered = new Set<string>([
      ...SECTIONS.map((section) => section.module),
      ...CLIENT_PORTAL.map((page) => page.module),
      ...CREW_PORTAL.map((page) => page.module),
      // The shell itself (top bar, nav, record drawer) and the sign-in page.
      "00-global-every-page",
      "01-login-access",
    ]);
    for (const id of modules.keys()) expect(covered, id).toContain(id);
  });

  it("points every section at a module that exists", () => {
    for (const section of SECTIONS) expect(modules.has(section.module), section.id).toBe(true);
  });

  it("maps every portal page to real portal features", () => {
    for (const page of [...CLIENT_PORTAL, ...CREW_PORTAL]) {
      const names = modules.get(page.module)!.features.map((feature) => feature.feature);
      for (const name of page.features) expect(names, `${page.href}: ${name}`).toContain(name);
    }
  });

  it("covers every client and freelancer portal feature", () => {
    for (const [portal, id] of [
      [CLIENT_PORTAL, "14-client-portal"],
      [CREW_PORTAL, "15-freelancer-portal"],
    ] as const) {
      const mapped = new Set(portal.flatMap((page) => page.features));
      for (const feature of modules.get(id)!.features) expect(mapped, feature.feature).toContain(feature.feature);
    }
  });

  it("only uses milestones that exist in the build plan", () => {
    const codes = parseBuildPlan(readFileSync(path.join(docs, "build-plan.md"), "utf8")).map((m) => m.code);
    expect(codes).toEqual(Array.from({ length: 14 }, (_, i) => `M${i}`));
    for (const item of [...SECTIONS, ...CLIENT_PORTAL, ...CREW_PORTAL]) {
      for (const code of item.delivery.milestones) expect(codes, item.href).toContain(code);
      expect(item.delivery.phase === 0, item.href).toBe(item.delivery.milestones.length > 0);
    }
  });
});

describe("milestone text", () => {
  it("drops doc references and code ticks for display", async () => {
    const { plainText } = await import("@/lib/modules/parse");
    expect(plainText("Templates with tier picker (`docs/golf-packages.md`); golf club via Maps")).toBe(
      "Templates with tier picker; golf club via Maps",
    );
    expect(plainText("Every section in `docs/sitemap-index.md`, client portal")).toBe(
      "Every section in docs/sitemap-index.md, client portal",
    );
  });
});
