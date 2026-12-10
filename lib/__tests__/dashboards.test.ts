import { describe, expect, it } from "vitest";

import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import { getClientDashboard } from "@/lib/dashboards/client";
import { getEmployeeDashboard } from "@/lib/dashboards/employee";
import { getFreelancerDashboard } from "@/lib/dashboards/freelancer";
import { getLeadershipDashboard } from "@/lib/dashboards/leadership";
import { invoiceState, sumMoney } from "@/lib/dashboards/shared";
import type { Viewer } from "@/lib/data";
import { createStoreSource } from "@/lib/data/store-source";
import { createMemoryStore, resetMemoryStoreForTests } from "@/lib/db/memory-store";
import { buildSeed } from "@/lib/db/seed";

// A fixed "now" (Monday 07/12/2026, 10:00 in Dublin) so the numbers are stable.
const NOW = new Date("2026-12-07T10:00:00Z");
resetMemoryStoreForTests();
const source = createStoreSource(createMemoryStore(() => NOW), () => NOW);
const data = buildSeed(NOW);
const viewer = (role: Role): Viewer => ({ id: demoUserForRole(role).id, role });

/** Every key anywhere in a value, so a test can say "no money field at all". */
function allKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => allKeys(item, keys));
  else if (value && typeof value === "object") {
    for (const [key, inner] of Object.entries(value)) {
      keys.add(key);
      allKeys(inner, keys);
    }
  }
  return keys;
}

const LEADERSHIP_ONLY = ["projectFinancials", "clientFeedback", "leads", "staffCapacity", "agentRuns", "agentBudgets"] as const;

describe("data source scoping (mirrors the RLS M1 will add)", () => {
  it("gives budgets, costs, feedback, pipeline, utilisation and AI spend to Leadership only", async () => {
    for (const method of LEADERSHIP_ONLY) {
      expect(await source[method](viewer("leadership")), method).not.toHaveLength(0);
      for (const role of ["employee", "freelance", "client"] as const) {
        expect(await source[method](viewer(role)), `${role} ${method}`).toEqual([]);
      }
    }
  });

  it("keeps client invoices from employees and freelancers", async () => {
    expect(await source.invoices(viewer("employee"))).toEqual([]);
    expect(await source.invoices(viewer("freelance"))).toEqual([]);
  });

  it("shows a client only their own company's projects, reviews, shoots and invoices", async () => {
    const client = viewer("client");
    const ownProjects = new Set(data.projects.filter((p) => p.clientId === "cl-kilbrannagh").map((p) => p.id));
    const projects = await source.projects(client);
    expect(projects.length).toBe(ownProjects.size);
    for (const project of projects) expect(project.clientId).toBe("cl-kilbrannagh");
    for (const invoice of await source.invoices(client)) expect(invoice.clientId).toBe("cl-kilbrannagh");
    for (const deliverable of await source.deliverables(client)) expect(ownProjects.has(deliverable.projectId)).toBe(true);
    for (const shoot of await source.shootDays(client)) expect(ownProjects.has(shoot.projectId)).toBe(true);
    expect((await source.clients(client)).map((c) => c.id)).toEqual(["cl-kilbrannagh"]);
  });

  it("never shows a client a draft invoice, internal health or the producer", async () => {
    const client = viewer("client");
    expect((await source.invoices(client)).some((invoice) => invoice.status === "draft")).toBe(false);
    for (const project of await source.projects(client)) {
      expect(project.health).toBeNull();
      expect(project.producerId).toBeNull();
    }
  });

  it("shows a freelancer only their own bookings, shoots and invoices", async () => {
    const freelance = viewer("freelance");
    const ownCrew = data.crew.find((member) => member.userId === freelance.id)!;
    const bookings = await source.crewBookings(freelance);
    expect(bookings.length).toBeGreaterThan(0);
    for (const booking of bookings) expect(booking.crewId).toBe(ownCrew.id);
    const bookedShoots = new Set(bookings.map((booking) => booking.shootDayId));
    for (const shoot of await source.shootDays(freelance)) expect(bookedShoots.has(shoot.id)).toBe(true);
    for (const invoice of await source.freelancerInvoices(freelance)) expect(invoice.crewId).toBe(ownCrew.id);
    // Their own record, plus co-crew confirmed on the same shoots (for the call sheet), with no contact email.
    const crew = await source.crew(freelance);
    expect(crew.map((member) => member.id)).toContain(ownCrew.id);
    for (const member of crew) if (member.id !== ownCrew.id) expect(member.email).toBeNull();
    expect(await source.tasks(freelance)).toEqual([]);
    expect(await source.deliverables(freelance)).toEqual([]);
  });

  it("gives an unknown portal login nothing", async () => {
    const stranger = { id: "99999999-0000-4000-8000-000000000000", role: "client" as const };
    expect(await source.projects(stranger)).toEqual([]);
    expect(await source.invoices(stranger)).toEqual([]);
    const strangerCrew = { ...stranger, role: "freelance" as const };
    expect(await source.crewBookings(strangerCrew)).toEqual([]);
    expect(await source.freelancerInvoices(strangerCrew)).toEqual([]);
  });
});

describe("dashboards by role", () => {
  it("Employee: counts projects and tasks, and carries no money at all", async () => {
    const dashboard = await getEmployeeDashboard(source, viewer("employee"));
    expect(dashboard.kpis.activeProjects).toBeGreaterThan(0);
    expect(dashboard.kpis.myOpenTasks).toBeGreaterThan(0);
    expect(dashboard.kpis.myOverdueTasks).toBeGreaterThan(0);
    expect(dashboard.projects.byStage.reduce((sum, row) => sum + row.count, 0)).toBe(data.projects.length);
    const keys = allKeys(dashboard);
    for (const forbidden of ["amountCents", "currency", "budget", "actualCost", "forecastCost", "marginPct", "amount"]) {
      expect(keys.has(forbidden), forbidden).toBe(false);
    }
    expect(JSON.stringify(dashboard)).not.toMatch(/€|£/);
  });

  it("Employee: even if the employee dashboard asked for money, the source would give none", async () => {
    // Running the leadership dashboard as an employee returns empty money, not leadership's numbers.
    const asEmployee = await getLeadershipDashboard(source, viewer("employee"));
    expect(asEmployee.budgets).toEqual([]);
    expect(asEmployee.kpis.invoiced12m.amountCents).toBe(0);
    expect(asEmployee.kpis.marginPct).toBeNull();
    expect(asEmployee.agents.spend30d.amountCents).toBe(0);
  });

  it("Client: sees their invoices paid and overdue, and nothing about costs", async () => {
    const dashboard = await getClientDashboard(source, viewer("client"));
    expect(dashboard.kpis.paid.amountCents).toBe(540000);
    expect(dashboard.kpis.overdue.amountCents).toBe(310000);
    expect(dashboard.kpis.overdueCount).toBe(1);
    expect(dashboard.kpis.awaitingReview).toBe(2);
    expect(dashboard.invoices.map((invoice) => invoice.number)).not.toContain("MAV-1059"); // draft
    const keys = allKeys(dashboard);
    for (const forbidden of ["budget", "actualCost", "forecastCost", "marginPct", "health", "producerId", "callSheet"]) {
      expect(keys.has(forbidden), forbidden).toBe(false);
    }
    const otherClients = data.clients.filter((c) => c.id !== "cl-kilbrannagh").map((c) => c.name);
    const text = JSON.stringify(dashboard);
    for (const name of otherClients) expect(text).not.toContain(name);
  });

  it("Freelancer: sees their own bookings and invoices, with no rates or budgets", async () => {
    const dashboard = await getFreelancerDashboard(source, viewer("freelance"));
    expect(dashboard.kpis.upcoming).toBe(4);
    expect(dashboard.kpis.pencilled).toBe(2);
    expect(dashboard.holdsToAnswer).toBe(2);
    expect(dashboard.kpis.awaitingPayment).toEqual([{ currency: "EUR", amountCents: 162500 }]);
    const keys = allKeys(dashboard);
    for (const forbidden of ["rate", "dayRate", "budget", "actualCost", "forecastCost", "marginPct"]) {
      expect(keys.has(forbidden), forbidden).toBe(false);
    }
    // Other crew's invoices (GK-, EF-) never appear.
    expect(dashboard.invoices.every((invoice) => invoice.reference.startsWith("TA-"))).toBe(true);
    // Call sheets only count as ready once sent and the booking is confirmed.
    for (const booking of dashboard.bookings) if (booking.status === "pencil") expect(booking.callSheetReady).toBe(false);
  });

  it("Leadership: the full picture", async () => {
    const dashboard = await getLeadershipDashboard(source, viewer("leadership"));
    expect(dashboard.kpis.activeProjects).toBe(8);
    expect(dashboard.kpis.overdueCount).toBe(2);
    expect(dashboard.kpis.overdue.amountCents).toBe(310000 + 445000);
    expect(dashboard.budgets.find((row) => row.projectId === "pr-rathcoole")?.overBudget).toBe(true);
    expect(dashboard.budgets[0].projectId).toBe("pr-rathcoole"); // worst margin first
    expect(dashboard.kpis.happiness).not.toBeNull();
    expect(dashboard.pipeline.stages.reduce((sum, stage) => sum + stage.count, 0)).toBe(7);
    expect(dashboard.agents.awaitingApproval).toBe(6);
    expect(dashboard.finance.monthly).toHaveLength(6);
    expect(dashboard.finance.freelancerPayables).toEqual([
      { currency: "EUR", amountCents: 162500 + 285000 }, // includes the queried DP invoice
      { currency: "GBP", amountCents: 56000 },
    ]);
  });
});

describe("helpers", () => {
  it("works out overdue from the due date", () => {
    expect(invoiceState({ status: "issued", due: "2026-12-06" }, "2026-12-07")).toBe("overdue");
    expect(invoiceState({ status: "issued", due: "2026-12-07" }, "2026-12-07")).toBe("due");
    expect(invoiceState({ status: "paid", due: "2026-01-01" }, "2026-12-07")).toBe("paid");
  });

  it("never adds euros to pounds", () => {
    expect(
      sumMoney([
        { currency: "GBP", amountCents: 100 },
        { currency: "EUR", amountCents: 200 },
        { currency: "EUR", amountCents: 50 },
      ]),
    ).toEqual([
      { currency: "EUR", amountCents: 250 },
      { currency: "GBP", amountCents: 100 },
    ]);
  });
});
