import type { Role } from "./roles";

/**
 * The four demo logins (docs/demo-setup.md → Demo logins). All names, the
 * client company and the email domain are fictional. The `.example` top-level
 * domain is reserved, so these addresses can never reach a real inbox.
 *
 * The ids are fixed so the Supabase seed (db/supabase/seed.sql) and the
 * cookie-based demo session agree on who is who.
 */
export type DemoUser = {
  id: string;
  role: Role;
  fullName: string;
  email: string;
  title: string;
  /** Shown on the sign-in screen to explain what this login is for. */
  blurb: string;
  /** Client users belong to one client company; everyone else has none. */
  company?: string;
};

export const DEMO_USERS: readonly DemoUser[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    role: "leadership",
    fullName: "Niamh Gallagher",
    email: "niamh.gallagher@rooster.example",
    title: "Managing Director",
    blurb: "Sees everything: money, margins, pipeline and admin.",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    role: "employee",
    fullName: "Cian Doyle",
    email: "cian.doyle@rooster.example",
    title: "Producer",
    blurb: "Runs projects, shoots and post. No rates, budgets or margins.",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    role: "freelance",
    fullName: "Tom Ashworth",
    email: "tom.ashworth@crew.example",
    title: "Camera Operator · Freelance",
    blurb: "Only his own bookings, call sheets and invoices.",
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    role: "client",
    fullName: "Aoife Brennan",
    email: "aoife.brennan@kilbrannagh.example",
    title: "Marketing Manager",
    company: "Kilbrannagh Golf & Country Club",
    blurb: "Only Kilbrannagh's projects, decks, reviews and invoices.",
  },
] as const;

export function findDemoUser(id: string | undefined | null): DemoUser | undefined {
  if (!id) return undefined;
  return DEMO_USERS.find((user) => user.id === id);
}

export function demoUserForRole(role: Role): DemoUser {
  const user = DEMO_USERS.find((candidate) => candidate.role === role);
  if (!user) throw new Error(`No demo user for role ${role}`);
  return user;
}
