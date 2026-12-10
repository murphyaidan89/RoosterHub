import { describe, expect, it } from "vitest";

import { DEMO_USERS, demoUserForRole } from "@/lib/auth/demo-users";
import { ROLES, isStaff, landingPath, rolesFromAudience } from "@/lib/auth/roles";
import { SECTIONS, canSeeSection, sectionsForRole } from "@/lib/nav/sections";

describe("roles", () => {
  it("lands each role in the right place", () => {
    expect(landingPath("leadership")).toBe("/home");
    expect(landingPath("employee")).toBe("/home");
    expect(landingPath("freelance")).toBe("/portal/crew");
    expect(landingPath("client")).toBe("/portal/client");
  });

  it("treats only leadership and employees as staff", () => {
    expect(ROLES.filter(isStaff)).toEqual(["leadership", "employee"]);
  });

  it("reads the 'Who sees it' column", () => {
    expect(rolesFromAudience("All (scoped by role)")).toEqual(["leadership", "employee", "freelance", "client"]);
    expect(rolesFromAudience("Leadership/Ops")).toEqual(["leadership"]);
    expect(rolesFromAudience("Leadership/Ops, Employee, Client")).toEqual(["leadership", "employee", "client"]);
    expect(rolesFromAudience("Freelance")).toEqual(["freelance"]);
  });
});

describe("navigation by role", () => {
  it("gives Leadership & Ops every section", () => {
    expect(sectionsForRole("leadership")).toHaveLength(SECTIONS.length);
  });

  it("hides Admin from employees", () => {
    expect(canSeeSection("employee", "admin")).toBe(false);
    expect(sectionsForRole("employee").map((section) => section.id)).not.toContain("admin");
  });

  it("keeps the whole Business group from employees", () => {
    const business = SECTIONS.filter((section) => section.group === "Business");
    expect(business.map((section) => section.id).sort()).toEqual(["finance", "people", "reports", "sales"]);
    for (const section of business) expect(canSeeSection("employee", section.id), section.id).toBe(false);
    expect(sectionsForRole("employee").some((section) => section.group === "Business")).toBe(false);
  });

  it("gives freelancers and clients no hub sections at all", () => {
    expect(sectionsForRole("freelance")).toEqual([]);
    expect(sectionsForRole("client")).toEqual([]);
  });
});

describe("demo users", () => {
  it("has exactly one per role, with fictional .example addresses", () => {
    expect(DEMO_USERS.map((user) => user.role).sort()).toEqual([...ROLES].sort());
    for (const user of DEMO_USERS) expect(user.email).toMatch(/\.example$/);
  });

  it("only gives the client a company", () => {
    expect(demoUserForRole("client").company).toBeTruthy();
    expect(DEMO_USERS.filter((user) => user.company)).toHaveLength(1);
  });
});
