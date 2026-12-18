import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import { feeToMatch, financialsFromSheet, lineEstimateCents, lineForecastCents, pricedStarterLines, sectionOf, sheetTotals, starterLines } from "@/lib/budget/sheet";
import { settleLegacyBudgetSheets, startBudgetSheet, syncProjectFinancials } from "@/lib/budget/sync";
import { createMemoryStore, resetMemoryStoreForTests } from "@/lib/db/memory-store";
import { buildSeed } from "@/lib/db/seed";
import { PermissionError } from "@/lib/db/store";

const eur = (euros: number) => ({ amountCents: Math.round(euros * 100), currency: "EUR" as const });
const line = (category: string, estimate: number, actual: number) => ({ category, estimate: eur(estimate), actual: eur(actual), units: null, time: null, rate: null });

describe("budget sheet maths", () => {
  it("multiplies units × time × rate, treating blanks as 1", () => {
    expect(lineEstimateCents(2, 3, 55000)).toBe(330000);
    expect(lineEstimateCents(null, 4, 12550)).toBe(50200);
    expect(lineEstimateCents(1, 200, 42)).toBe(8400);
  });

  it("forecasts each line at its estimate until spend passes it or the line is final", () => {
    expect(lineForecastCents(line("post", 1000, 0))).toBe(100000);
    expect(lineForecastCents(line("post", 1000, 1300))).toBe(130000);
    // Part-spent: still expect the whole estimate.
    expect(lineForecastCents(line("post", 1000, 700))).toBe(100000);
    // All costs in: the actual, even under the estimate.
    expect(lineForecastCents({ ...line("post", 1000, 700), final: true })).toBe(70000);
  });

  it("adds fee and insurance to the subtotal for the client total, and insurance to costs", () => {
    const totals = sheetTotals([line("production", 10000, 6000), line("post", 5000, 0), line("crew", 1000, 1200)], 15, 2);
    expect(totals.subtotal).toBe(1600000);
    expect(totals.fee).toBe(240000);
    expect(totals.insurance).toBe(32000);
    expect(totals.total).toBe(1872000);
    expect(totals.actualCost).toBe(Math.round(720000 * 1.02));
    expect(totals.forecastCost).toBe(Math.round((1000000 + 500000 + 120000) * 1.02));
    expect(totals.margin).toBe(totals.total - totals.forecastCost);
    // Older "crew" lines count as Production crew.
    expect(totals.bySection.find((row) => row.section === "production")).toMatchObject({ estimate: 1100000, lines: 2 });
    expect(financialsFromSheet(totals).budget).toEqual({ amountCents: 1872000, currency: "EUR" });
  });

  it("maps old categories to sections", () => {
    expect(sectionOf("kit")).toBe("equipment");
    expect(sectionOf("crew")).toBe("production");
    expect(sectionOf("licence")).toBe("licence");
    expect(sectionOf("something else")).toBe("other");
  });

  it("finds the fee that matches an agreed price", () => {
    expect(feeToMatch(1000000, 2, 1170000)).toBe(15);
    expect(feeToMatch(1000000, 2, 900000)).toBeNull();
    expect(feeToMatch(0, 2, 900000)).toBeNull();
  });

  it("builds starter lines from the package crew, one line per role", () => {
    const lines = starterLines({ shootDays: 2, crewRoles: ["Camera operator", "Camera operator", "Producer"], deliverables: 6, premiumMusic: true });
    const crew = lines.filter((row) => row.category === "production" && row.unitLabel === "crew");
    expect(crew.map((row) => [row.description, row.units, row.time])).toEqual([
      ["Camera operator", 2, 2],
      ["Producer", 1, 2],
    ]);
    expect(lines.some((row) => row.description === "Premium music licence")).toBe(true);
    const priced = pricedStarterLines(lines, (item) => (item === "Producer" ? eur(340) : undefined), "EUR", "pr-x");
    expect(priced.find((row) => row.description === "Producer")!.estimate.amountCents).toBe(68000);
  });
});

describe("the sheet drives project financials", () => {
  const viewer = (role: Role) => ({ id: demoUserForRole(role).id, role });
  const actor = (role: Role) => ({ viewer: viewer(role), name: demoUserForRole(role).fullName, type: "person" as const });
  let store = createMemoryStore(() => new Date("2026-12-17T10:00:00Z"));
  beforeEach(() => {
    resetMemoryStoreForTests();
    store = createMemoryStore(() => new Date("2026-12-17T10:00:00Z"));
  });

  it("starting records: financials match the sheet wherever a project has lines", () => {
    const seed = buildSeed(new Date("2026-12-17T10:00:00Z"));
    const withLines = new Set(seed.budgetLines.map((row) => row.projectId));
    expect(withLines.size).toBeGreaterThanOrEqual(4);
    for (const fin of seed.projectFinancials.filter((row) => withLines.has(row.projectId))) {
      const lines = seed.budgetLines.filter((row) => row.projectId === fin.projectId);
      const totals = sheetTotals(lines, fin.feePct, fin.insurancePct, fin.budget.currency);
      expect(fin.budget.amountCents).toBe(totals.total);
      expect(fin.forecastCost.amountCents).toBe(totals.forecastCost);
      expect(fin.actualCost.amountCents).toBe(totals.actualCost);
    }
  });

  it("changing a line's actual updates the project's spend and forecast", async () => {
    const lead = actor("leadership");
    const [first] = (await store.list(lead.viewer, "budgetLines")).filter((row) => row.projectId === "pr-harbour");
    await store.update(lead, "budgetLines", first.id, { actual: eur(first.actual.amountCents / 100 + 1000) });
    const before = (await store.list(lead.viewer, "projectFinancials")).find((row) => row.projectId === "pr-harbour")!;
    await syncProjectFinancials(store, lead, "pr-harbour");
    const after = (await store.list(lead.viewer, "projectFinancials")).find((row) => row.projectId === "pr-harbour")!;
    expect(after.actualCost.amountCents - before.actualCost.amountCents).toBe(Math.round(100000 * 1.02));
    expect(after.budget.amountCents).toBe(before.budget.amountCents);
  });

  it("fills an empty sheet with the fee set to match the agreed budget", async () => {
    const lead = actor("leadership");
    const fin = (await store.list(lead.viewer, "projectFinancials")).find((row) => row.projectId === "pr-ballyfane")!;
    const pack = (await store.list(lead.viewer, "packages")).find((row) => row.template === "golf" && row.tier === "albatross");
    const count = await startBudgetSheet(store, lead, { projectId: "pr-ballyfane", pack, shootDays: 3, deliverables: 20, agreed: fin.budget });
    expect(count).toBeGreaterThan(15);
    const after = (await store.list(lead.viewer, "projectFinancials")).find((row) => row.projectId === "pr-ballyfane")!;
    expect(after.budget.amountCents).toBe(fin.budget.amountCents);
    expect(after.forecastCost.amountCents).toBeLessThan(after.budget.amountCents);
    expect(after.feePct).toBeGreaterThan(0);
  });

  it("settles older sheets with no fee so the total matches the agreed price", async () => {
    const lead = actor("leadership");
    const fin = (await store.list(lead.viewer, "projectFinancials")).find((row) => row.projectId === "pr-harbour")!;
    const subtotal = (await store.list(lead.viewer, "budgetLines")).filter((row) => row.projectId === "pr-harbour").reduce((sum, row) => sum + row.estimate.amountCents, 0);
    const agreed = Math.round(subtotal * 1.4);
    await store.update(lead, "projectFinancials", fin.id, { feePct: null, insurancePct: null, budget: { amountCents: agreed, currency: "EUR" } });
    expect(await settleLegacyBudgetSheets(store, lead)).toBeGreaterThan(0);
    const after = (await store.list(lead.viewer, "projectFinancials")).find((row) => row.projectId === "pr-harbour")!;
    expect(after.budget.amountCents).toBe(agreed);
    expect(after.feePct).toBeCloseTo(40, 3);
    expect(after.insurancePct).toBe(0);
  });

  it("only Leadership & Ops can see or change budget lines", async () => {
    for (const role of ["employee", "freelance", "client"] as Role[]) {
      expect(await store.list(viewer(role), "budgetLines")).toEqual([]);
      await expect(
        store.insert(actor(role), "budgetLines", {
          projectId: "pr-harbour",
          category: "post",
          description: "Sneaky",
          estimate: eur(1),
          actual: eur(0),
          sortOrder: null,
          units: null,
          unitLabel: null,
          time: null,
          timeLabel: null,
          rate: null,
          notes: null,
        }),
      ).rejects.toBeInstanceOf(PermissionError);
    }
  });
});
