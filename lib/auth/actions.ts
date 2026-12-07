"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { authMode, env } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findDemoUser } from "./demo-users";
import { DEMO_SESSION_COOKIE, DEMO_SESSION_MAX_AGE, signDemoSession } from "./demo-session";
import { landingPath } from "./roles";

const demoSignInSchema = z.object({ userId: z.uuid() });

export type SignInState = { error?: string };

/**
 * Signs in as one of the four demo users. Only available in demo mode.
 * With Supabase configured this is a real password sign-in, so row-level
 * security applies exactly as it would for that person.
 */
export async function signInAsDemoUser(userId: string): Promise<SignInState> {
  if (!env.demoMode) return { error: "Demo sign-in is turned off." };
  const parsed = demoSignInSchema.safeParse({ userId });
  const demoUser = parsed.success ? findDemoUser(parsed.data.userId) : undefined;
  if (!demoUser) return { error: "Unknown demo user." };

  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
    const { error } = await supabase.auth.signInWithPassword({
      email: demoUser.email,
      password: env.demoUserPassword,
    });
    if (error) {
      return { error: "Couldn't sign in to the demo database. Run `npm run db:reset` and try again." };
    }
  } else {
    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, await signDemoSession(demoUser.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DEMO_SESSION_MAX_AGE,
    });
  }

  redirect(landingPath(demoUser.role));
}

export async function signOut(): Promise<void> {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_SESSION_COOKIE);
  redirect("/login");
}
