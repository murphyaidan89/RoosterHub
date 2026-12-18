import { describe, expect, it } from "vitest";

import { journeyGaps, projectJourney } from "@/lib/projects/journey";

const base = {
  today: "2026-12-17",
  money: true,
  leads: [],
  briefs: [{ projectId: "p1" }],
  estimates: [{ projectId: "p1", status: "approved" }],
  tasks: [
    { projectId: "p1", phase: "pre_production", status: "done" },
    { projectId: "p1", phase: "pre_production", status: "todo" },
  ],
  shootDays: [{ id: "s1", projectId: "p1", date: "2026-12-18" }],
  callSheets: [{ projectId: "p1", shootDayId: "s1", status: "draft" }],
  bookings: [{ projectId: "p1", status: "confirmed", backup: false }],
  deliverables: [{ projectId: "p1", status: "in_edit" }],
  invoices: [],
  milestones: [{ projectId: "p1", kind: "deposit", status: "raised" }],
};

describe("project journey", () => {
  it("puts the project on its stage and lists what's missing", () => {
    const steps = projectJourney({ ...base, project: { id: "p1", stage: "shoot_week" } });
    expect(steps.map((step) => step.id)).toEqual(["lead", "brief", "estimate", "pre_production", "shoot", "post", "delivery", "invoice", "wrap"]);
    expect(steps.find((step) => step.state === "current")?.id).toBe("shoot");
    const gaps = journeyGaps(steps).map((gap) => `${gap.step}: ${gap.check.label}`);
    expect(gaps).toContain("Pre-production: 1 of 2 pre-production tasks done");
    expect(gaps).toContain("Shoot: 0 of 1 call sheet sent");
  });

  it("leaves money steps out for the team", () => {
    const steps = projectJourney({ ...base, money: false, estimates: [], invoices: [], milestones: [], project: { id: "p1", stage: "post" } });
    expect(steps.some((step) => step.id === "estimate" || step.id === "invoice")).toBe(false);
  });

  it("moves a delivered project to Invoice while invoices are unpaid", () => {
    const steps = projectJourney({ ...base, invoices: [{ projectId: "p1", status: "issued", kind: "final" }], project: { id: "p1", stage: "delivered" } });
    expect(steps.find((step) => step.state === "current")?.id).toBe("invoice");
  });
});
