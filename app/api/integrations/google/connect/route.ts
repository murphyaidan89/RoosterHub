import { NextResponse, type NextRequest } from "next/server";

import { getSessionUser } from "@/lib/auth/session";
import { isStaff, landingPath } from "@/lib/auth/roles";
import {
  buildAuthUrl,
  codeChallenge,
  googleClientFromEnv,
  publicOrigin,
  randomToken,
  redirectUri,
} from "@/integrations/google/oauth";
import {
  defaultKeyMaterial,
  GOOGLE_OAUTH_COOKIE,
  GOOGLE_OAUTH_MAX_AGE,
  sealOAuth,
} from "@/integrations/google/token-store";

/** Starts "Connect Google": sends a signed-in staff member to Google's consent screen. */
export async function GET(request: NextRequest) {
  const origin = publicOrigin(request);
  const home = new URL("/home", origin);
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  if (!isStaff(user.role)) return NextResponse.redirect(new URL(landingPath(user.role), origin));

  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  if (!client || !material) {
    home.searchParams.set("google", "not-configured");
    return NextResponse.redirect(home);
  }

  const state = randomToken();
  const verifier = randomToken(48);
  const url = buildAuthUrl({
    client,
    redirectUri: redirectUri(origin),
    state,
    codeChallenge: await codeChallenge(verifier),
  });

  const response = NextResponse.redirect(url);
  response.cookies.set(GOOGLE_OAUTH_COOKIE, await sealOAuth({ userId: user.id, state, verifier }, material), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/integrations/google",
    maxAge: GOOGLE_OAUTH_MAX_AGE,
  });
  return response;
}
