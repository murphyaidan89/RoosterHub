import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import { createMemoryStore, resetMemoryStoreForTests } from "@/lib/db/memory-store";

const viewer = (role: Role) => ({ id: demoUserForRole(role).id, role });
const actor = (role: Role) => ({ viewer: viewer(role), name: demoUserForRole(role).fullName, type: "person" as const });

describe("deleting a project", () => {
  it("takes its tasks, shoot days and budget with it, and clears optional links", async () => {
    resetMemoryStoreForTests();
    const store = createMemoryStore(() => new Date("2026-12-17T10:00:00Z"));
    const lead = actor("leadership");
    await expect(store.remove(actor("employee"), "projects", "pr-kil-summer")).rejects.toThrow();
    await store.remove(lead, "projects", "pr-kil-summer");
    const left = async (table: "tasks" | "shootDays" | "budgetLines" | "projectFinancials" | "crewBookings") =>
      (await store.list(lead.viewer, table)).filter((row) => row.projectId === "pr-kil-summer").length;
    for (const table of ["tasks", "shootDays", "budgetLines", "projectFinancials", "crewBookings"] as const) expect(await left(table)).toBe(0);
    expect((await store.list(lead.viewer, "projects")).some((row) => row.id === "pr-kil-summer")).toBe(false);
    resetMemoryStoreForTests();
  });
});
