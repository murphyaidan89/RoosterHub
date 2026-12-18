import { NextResponse, type NextRequest } from "next/server";

import { DEMO_SESSION_COOKIE, verifyDemoSession } from "@/lib/auth/demo-session";
import { isSupabaseConfigured } from "@/lib/env";
import { updateSupabaseSession } from "@/lib/supabase/proxy";

/** /api/cron and the Monday webhook check their own secrets; /sign/[token] pages check the secret in the link. */
const PUBLIC_PATHS = ["/login", "/sign", "/api/cron", "/api/integrations/monday/webhook"];

/**
 * First line of defence: anyone not signed in is sent to /login. Role checks
 * live in the server layouts and pages, and data access is enforced by
 * row-level security in the database.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  let response = NextResponse.next({ request });
  let signedIn: boolean;
  if (isSupabaseConfigured()) {
    const result = await updateSupabaseSession(request);
    response = result.response;
    signedIn = result.signedIn;
  } else {
    signedIn = Boolean(await verifyDemoSession(request.cookies.get(DEMO_SESSION_COOKIE)?.value));
  }

  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
