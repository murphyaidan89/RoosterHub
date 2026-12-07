import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { authMode } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findDemoUser } from "./demo-users";
import { DEMO_SESSION_COOKIE, verifyDemoSession } from "./demo-session";
import { isStaff, landingPath, roleSchema, type Role } from "./roles";

export type SessionUser = {
  id: string;
  role: Role;
  fullName: string;
  email: string;
  title: string | null;
  company: string | null;
};

/**
 * The signed-in user, or null. With Supabase configured the role comes from
 * the `profiles` table (read through RLS as that user); otherwise from the
 * signed demo cookie. Cached per request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return null;
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, full_name, email, title, company")
      .eq("id", userId)
      .maybeSingle();
    if (!profile) return null;
    const role = roleSchema.safeParse(profile.role);
    if (!role.success) return null;
    return {
      id: profile.id,
      role: role.data,
      fullName: profile.full_name,
      email: profile.email,
      title: profile.title,
      company: profile.company,
    };
  }

  const cookieStore = await cookies();
  const userId = await verifyDemoSession(cookieStore.get(DEMO_SESSION_COOKIE)?.value);
  const demo = findDemoUser(userId);
  if (!demo) return null;
  return {
    id: demo.id,
    role: demo.role,
    fullName: demo.fullName,
    email: demo.email,
    title: demo.title,
    company: demo.company ?? null,
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** Staff-only areas: freelancers and clients are sent to their portal. */
export async function requireStaff(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isStaff(user.role)) redirect(landingPath(user.role));
  return user;
}

/** Portal areas: anyone else is sent to where they belong. */
export async function requireRole(role: Role): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== role) redirect(landingPath(user.role));
  return user;
}
