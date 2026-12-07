/**
 * Runtime switches. Every key is optional: when one is missing the matching
 * adapter or agent falls back to its mock, so the demo runs with zero keys.
 */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  /** Demo mode adds the role switcher and the demo sign-in cards. On unless explicitly "false". */
  demoMode: process.env.NEXT_PUBLIC_DEMO_MODE !== "false",
  demoSessionSecret: process.env.DEMO_SESSION_SECRET,
  demoUserPassword: process.env.DEMO_USER_PASSWORD ?? "rooster-demo",
};

/** True when a Supabase project (local or hosted) is configured. */
export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

/** How people sign in for this deployment. */
export type AuthMode = "supabase" | "demo-cookie";

export function authMode(): AuthMode {
  return isSupabaseConfigured() ? "supabase" : "demo-cookie";
}
