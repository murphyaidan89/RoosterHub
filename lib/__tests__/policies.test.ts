import { beforeEach, describe, expect, it } from "vitest";

import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import { createMemoryStore, resetMemoryStoreForTests } from "@/lib/db/memory-store";
import { LEADERSHIP_TABLES } from "@/lib/db/policies";
import { AUDIT_FIELDS, REGISTRY, TABLE_NAMES, type TableName } from "@/lib/db/registry";
import { buildSeed } from "@/lib/db/seed";
import { PermissionError } from "@/lib/db/store";

const NOW = new Date("2026-12-07T10:00:00Z");
const viewer = (role: Role) => ({ id: demoUserForRole(role).id, role });
const actor = (role: Role) => ({ viewer: viewer(role), name: demoUserForRole(role).fullName, type: "person" as const });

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

let store = createMemoryStore(() => NOW);
beforeEach(() => {
  resetMemoryStoreForTests();
  store = createMemoryStore(() => NOW);
});

describe("seed matches the data model", () => {
  const seed = buildSeed(NOW);
  it("has every column of every table on every row, plus the audit columns", () => {
    for (const table of TABLE_NAMES) {
      const columns = [...AUDIT_FIELDS, ...Object.keys(REGISTRY[table].columns)];
      for (const row of seed[table] as Record<string, unknown>[]) {
        for (const column of columns) expect(row, `${table}.${column} on ${row.id}`).toHaveProperty(column);
        for (const key of Object.keys(row)) expect(columns, `${table} has unknown field ${key}`).toContain(key);
      }
    }
  });

  it("uses unique ids and only fictional .example email addresses", () => {
    for (const table of TABLE_NAMES) {
      const ids = (seed[table] as { id: string }[]).map((row) => row.id);
      expect(new Set(ids).size, table).toBe(ids.length);
    }
    const emails = JSON.stringify(seed).match(/[\w.+-]+@[\w.-]+/g) ?? [];
    for (const email of emails) expect(email, email).toMatch(/\.example$/);
  });

  it("tells the story: a bad-weather shoot this week, an overdue invoice, a cut awaiting review, over budget", () => {
    expect(seed.shootDays.some((shoot) => shoot.weatherRisk === "poor" && shoot.backupDate)).toBe(true);
    expect(seed.invoices.some((invoice) => invoice.status === "issued" && invoice.due < "2026-12-07")).toBe(true);
    expect(seed.reviewRounds.some((round) => round.status === "awaiting_client")).toBe(true);
    expect(seed.projectFinancials.some((row) => row.forecastCost.amountCents > row.budget.amountCents)).toBe(true);
    expect(seed.crew.length).toBeGreaterThanOrEqual(40);
  });
});

describe("Leadership & Ops sees everything", () => {
  it("reads every table", async () => {
    for (const table of TABLE_NAMES) {
      if (table === "notifications" || table === "emailThreads" || table === "savedViews" || table === "checkIns" || table === "customOptions" || table === "customAgents" || table === "projectFiles" || table === "callSheetTemplates" || table === "workspaceSettings") continue;
      expect((await store.list(viewer("leadership"), table)).length, table).toBeGreaterThan(0);
    }
  });
});

describe("Employee: no rates, costs, budgets, margins, estimates or the Business group", () => {
  it("can't read any leadership-only table", async () => {
    for (const table of LEADERSHIP_TABLES) {
      expect(await store.list(viewer("employee"), table), table).toEqual([]);
    }
  });

  it("can't read invoices, estimates or anyone else's leave, time or expenses", async () => {
    const employee = viewer("employee");
    expect(await store.list(employee, "invoices")).toEqual([]);
    expect(await store.list(employee, "estimates")).toEqual([]);
    for (const table of ["leave", "timeEntries", "expenses"] as const) {
      for (const row of await store.list(employee, table)) expect(row.userId).toBe(employee.id);
    }
  });

  it("gets no money field anywhere in any table it can read", async () => {
    for (const table of TABLE_NAMES) {
      if (table === "expenses") continue; // their own expense claims
      const rows = await store.list(viewer("employee"), table);
      const keys = allKeys(rows);
      expect(keys.has("amountCents"), `${table} carries money`).toBe(false);
    }
  });

  it("can't see a budget section of a deck, or approvals about money", async () => {
    const sections = await store.list(viewer("employee"), "deckSections");
    expect(sections.some((section) => section.internalOnly)).toBe(false);
    const approvals = await store.list(viewer("employee"), "approvals");
    expect(approvals.every((approval) => approval.audience === "staff")).toBe(true);
  });

  it("can't write to a leadership table or raise an invoice", async () => {
    await expect(
      store.insert(actor("employee"), "crewRates", { crewId: "cr-tom", dayRate: { amountCents: 1, currency: "EUR" } }),
    ).rejects.toBeInstanceOf(PermissionError);
    await expect(store.update(actor("employee"), "invoices", "in-1", { status: "paid" })).rejects.toThrow();
  });

  it("can't make themselves leadership", async () => {
    await expect(store.update(actor("employee"), "profiles", viewer("employee").id, { role: "leadership" })).rejects.toBeInstanceOf(
      PermissionError,
    );
  });
});

describe("Freelance: only their own jobs, and never a rate", () => {
  it("never sees a rate, budget or cost", async () => {
    for (const table of TABLE_NAMES) {
      const rows = await store.list(viewer("freelance"), table);
      const keys = allKeys(rows);
      for (const forbidden of ["dayRate", "budget", "actualCost", "unitCost", "cost"]) {
        expect(keys.has(forbidden), `${table}.${forbidden}`).toBe(false);
      }
      if (table === "freelancerInvoices") continue; // their own invoice amounts
      expect(keys.has("amountCents"), `${table} carries money`).toBe(false);
    }
  });

  it("sees only shoots they're booked on, and only sent call sheets", async () => {
    const freelance = viewer("freelance");
    const bookings = await store.list(freelance, "crewBookings");
    const own = bookings.filter((booking) => booking.crewId === "cr-tom");
    const shootIds = new Set(own.filter((b) => b.status !== "declined").map((booking) => booking.shootDayId));
    for (const shoot of await store.list(freelance, "shootDays")) expect(shootIds.has(shoot.id)).toBe(true);
    for (const sheet of await store.list(freelance, "callSheets")) {
      expect(sheet.status).toBe("sent");
      expect(shootIds.has(sheet.shootDayId)).toBe(true);
    }
    // Co-crew appear only as confirmed bookings on the same shoots.
    for (const booking of bookings.filter((b) => b.crewId !== "cr-tom")) {
      expect(shootIds.has(booking.shootDayId)).toBe(true);
      expect(booking.status).toBe("confirmed");
    }
  });

  it("sees no tasks, clients' invoices, estimates, inbox, approvals or other freelancers' invoices", async () => {
    const freelance = viewer("freelance");
    for (const table of ["tasks", "invoices", "estimates", "emailThreads", "approvals", "leads", "deliverables"] as const) {
      expect(await store.list(freelance, table), table).toEqual([]);
    }
    for (const invoice of await store.list(freelance, "freelancerInvoices")) expect(invoice.crewId).toBe("cr-tom");
  });

  it("only sees crew-visible deck sections and knowledge docs", async () => {
    for (const section of await store.list(viewer("freelance"), "deckSections")) expect(section.crewVisible).toBe(true);
    for (const doc of await store.list(viewer("freelance"), "knowledgeDocs")) expect(doc.crewVisible).toBe(true);
  });

  it("can confirm their own hold but not someone else's", async () => {
    await store.update(actor("freelance"), "crewBookings", "cb-3", { status: "confirmed" });
    await expect(store.update(actor("freelance"), "crewBookings", "cb-24", { status: "confirmed" })).rejects.toThrow();
  });

  it("can only change the answer on a booking, not the role or project", async () => {
    await expect(store.update(actor("freelance"), "crewBookings", "cb-3", { role: "Director" })).rejects.toBeInstanceOf(PermissionError);
  });

  it("can't submit an invoice as someone else", async () => {
    await expect(
      store.insert(actor("freelance"), "freelancerInvoices", {
        crewId: "cr-grainne",
        projectId: "pr-kil-summer",
        bookingId: null,
        reference: "X",
        description: null,
        amount: { amountCents: 100, currency: "EUR" },
        submitted: "2026-12-07",
        status: "submitted",
        approvedBy: null,
        paidOn: null,
      }),
    ).rejects.toBeInstanceOf(PermissionError);
  });
});

describe("Client: only their own company, never costs or internal notes", () => {
  it("never sees another client's anything", async () => {
    const client = viewer("client");
    expect((await store.list(client, "clients")).map((row) => row.id)).toEqual(["cl-kilbrannagh"]);
    const projects = await store.list(client, "projects");
    expect(projects.length).toBeGreaterThan(0);
    for (const project of projects) expect(project.clientId).toBe("cl-kilbrannagh");
    const ids = new Set(projects.map((project) => project.id));
    for (const table of ["deliverables", "reviewRounds", "reviewComments", "shootDays", "decks", "deckSections", "shots"] as const) {
      for (const row of await store.list(client, table)) expect(ids.has((row as { projectId: string }).projectId), table).toBe(true);
    }
    for (const invoice of await store.list(client, "invoices")) expect(invoice.clientId).toBe("cl-kilbrannagh");
    for (const estimate of await store.list(client, "estimates")) expect(estimate.clientId).toBe("cl-kilbrannagh");
  });

  it("never sees costs, internal comments, drafts, health or the internal review stage", async () => {
    const client = viewer("client");
    for (const table of TABLE_NAMES) {
      const keys = allKeys(await store.list(client, table));
      for (const forbidden of ["unitCost", "dayRate", "actualCost", "forecastCost", "budget", "cost"]) {
        expect(keys.has(forbidden), `${table}.${forbidden}`).toBe(false);
      }
    }
    for (const comment of await store.list(client, "comments")) expect(comment.audience).toBe("client");
    for (const invoice of await store.list(client, "invoices")) expect(invoice.status).not.toBe("draft");
    for (const estimate of await store.list(client, "estimates")) expect(estimate.status).not.toBe("draft");
    for (const round of await store.list(client, "reviewRounds")) expect(round.status).not.toBe("internal_review");
    for (const section of await store.list(client, "deckSections")) {
      expect(section.clientVisible).toBe(true);
      expect(section.internalOnly).toBe(false);
    }
    for (const project of await store.list(client, "projects")) expect(project.health).toBeNull();
    expect(await store.list(client, "tasks")).toEqual([]);
    expect(await store.list(client, "crew")).toEqual([]);
  });

  it("can approve their own review round and submit a brief, but not for another club", async () => {
    await store.update(actor("client"), "reviewRounds", "rr-2", { status: "approved" });
    await expect(store.update(actor("client"), "reviewRounds", "rr-4", { status: "approved" })).rejects.toThrow();
    const brief = {
      projectId: null,
      title: "Test",
      objective: "",
      keyMessages: "",
      audience: "",
      mustHaves: "",
      references: [],
      toneWords: [],
      platforms: [],
      budgetRange: null,
      submittedBy: viewer("client").id,
      status: "new" as const,
    };
    await store.insert(actor("client"), "briefs", { ...brief, clientId: "cl-kilbrannagh" });
    await expect(store.insert(actor("client"), "briefs", { ...brief, clientId: "cl-ballyfane" })).rejects.toBeInstanceOf(PermissionError);
  });
});

describe("activity log", () => {
  it("records who changed what, and whether a person or an agent did it", async () => {
    await store.update({ ...actor("employee"), type: "agent", name: "Weather watch (AI)" }, "shootDays", "sd-kil-2", { weatherRisk: "poor" });
    const log = await store.list(viewer("leadership"), "activityLog");
    const entry = log.find((row) => row.recordId === "sd-kil-2" && row.field === "weatherRisk");
    expect(entry).toMatchObject({ actorType: "agent", actorName: "Weather watch (AI)", oldValue: "watch", newValue: "poor" });
  });

  it("can't be written to directly", async () => {
    await expect(
      store.insert(actor("leadership"), "activityLog" as TableName, {} as never),
    ).rejects.toBeInstanceOf(PermissionError);
  });
});

describe("editing like a PM tool keeps the role rules", () => {
  const option = { optionSet: "taskStatus", value: "waiting_on_client", label: "Waiting on client", tone: "warn" as const, position: 0 };

  it("the team can add a dropdown option; freelancers and clients can't, but can read the labels", async () => {
    await store.insert(actor("employee"), "customOptions", option);
    await expect(store.insert(actor("freelance"), "customOptions", { ...option, value: "x" })).rejects.toThrow(PermissionError);
    await expect(store.insert(actor("client"), "customOptions", { ...option, value: "y" })).rejects.toThrow(PermissionError);
    expect((await store.list(viewer("client"), "customOptions")).map((row) => row.value)).toEqual(["waiting_on_client"]);
  });

  it("only Leadership can add a client from a dropdown", async () => {
    const client = {
      name: "Quick Club",
      kind: "golf" as const,
      brands: [],
      billingAddress: "",
      paymentTermsDays: 30,
      currency: "EUR" as const,
      accountingId: null,
      ownerId: null,
      website: null,
      brandKit: null,
      seasonMonth: null,
    };
    await expect(store.insert(actor("employee"), "clients", client)).rejects.toThrow(PermissionError);
    expect((await store.insert(actor("leadership"), "clients", client)).name).toBe("Quick Club");
  });

  it("the team can add, edit and delete tasks and subtasks, but only Leadership deletes a project", async () => {
    const [project] = await store.list(viewer("employee"), "projects");
    const parent = await store.insert(actor("employee"), "tasks", {
      title: "Parent",
      projectId: project.id,
      phase: "pre_production",
      assigneeId: null,
      start: null,
      due: null,
      status: "todo",
      priority: "normal",
      parentId: null,
      dependsOn: null,
      notes: null,
      lastConfirmedAt: null,
      snoozedUntil: null,
      mondayId: null,
    });
    const child = await store.insert(actor("employee"), "tasks", { ...parent, id: undefined, title: "Child", parentId: parent.id } as never);
    await store.update(actor("employee"), "tasks", child.id, { status: "done", due: "2026-12-20" });
    await store.remove(actor("employee"), "tasks", child.id);
    await store.remove(actor("employee"), "tasks", parent.id);
    await expect(store.remove(actor("employee"), "projects", project.id)).rejects.toThrow(PermissionError);
    await expect(store.insert(actor("freelance"), "tasks", { ...parent, id: undefined, title: "Nope" } as never)).rejects.toThrow(PermissionError);
  });
});

describe("custom agents (Settings → Agents → Add AI agent)", () => {
  const agent = {
    agentKey: "custom-brief-checker",
    name: "Brief checker",
    purpose: "Checks new briefs for missing details",
    prompt: "Look at each new brief and list what's missing.",
    model: "xai:grok-4",
    level: 1 as const,
    tools: ["hub.read"],
    touchesMoneyOrMessages: false,
    monthlyBudget: { amountCents: 1000, currency: "EUR" as const },
    owner: "Leadership & Ops",
  };

  it("only Leadership & Ops can add, see or remove them", async () => {
    const row = await store.insert(actor("leadership"), "customAgents", agent);
    expect((await store.list(viewer("leadership"), "customAgents")).map((r) => r.agentKey)).toContain("custom-brief-checker");
    for (const role of ["employee", "freelance", "client"] as const) {
      expect(await store.list(viewer(role), "customAgents"), role).toHaveLength(0);
      await expect(store.insert(actor(role), "customAgents", { ...agent, agentKey: `custom-${role}` }), role).rejects.toBeInstanceOf(PermissionError);
      await expect(store.remove(actor(role), "customAgents", row.id), role).rejects.toThrow();
    }
    await store.remove(actor("leadership"), "customAgents", row.id);
    expect(await store.list(viewer("leadership"), "customAgents")).toHaveLength(0);
  });
});
