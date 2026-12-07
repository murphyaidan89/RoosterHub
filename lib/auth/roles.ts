import { z } from "zod";

/**
 * The four roles. The database enum `app_role` uses the same values, and
 * row-level security reads them from `profiles.role`. Nothing in the UI is a
 * permission boundary on its own: these helpers only decide what to render
 * and where to route; the database decides what can be read.
 */
export const ROLES = ["leadership", "employee", "freelance", "client"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

export const ROLE_LABELS: Record<Role, string> = {
  leadership: "Leadership & Ops",
  employee: "Employee",
  freelance: "Freelance",
  client: "Client",
};

/** Staff use the hub; freelancers and clients use their portals. */
export function isStaff(role: Role): role is "leadership" | "employee" {
  return role === "leadership" || role === "employee";
}

/** Where each role lands after signing in (01 Login & Access → role routing). */
export function landingPath(role: Role): string {
  switch (role) {
    case "leadership":
    case "employee":
      return "/home";
    case "freelance":
      return "/portal/crew";
    case "client":
      return "/portal/client";
  }
}

/** Maps the "Who sees it" column in docs/modules to roles. */
export function rolesFromAudience(audience: string): Role[] {
  const text = audience.toLowerCase();
  if (/^\s*all\b/.test(text)) return [...ROLES];
  const roles = new Set<Role>();
  if (text.includes("leadership")) roles.add("leadership");
  if (text.includes("employee")) roles.add("employee");
  if (text.includes("freelance")) roles.add("freelance");
  if (text.includes("client")) roles.add("client");
  return [...roles];
}
