import { NextResponse, type NextRequest } from "next/server";

import { getSessionUser } from "@/lib/auth/session";
import { isStaff, landingPath } from "@/lib/auth/roles";
import { createLiveGoogleAdapter } from "@/integrations/google/live";
import {
  exchangeCode,
  googleClientFromEnv,
  hasRequiredScopes,
  publicOrigin,
  redirectUri,
} from "@/integrations/google/oauth";
import {
  defaultKeyMaterial,
  GOOGLE_OAUTH_COOKIE,
  GOOGLE_TOKEN_COOKIE,
  GOOGLE_TOKEN_MAX_AGE,
  GOOGLE_VIEW_COOKIE,
  openOAuth,
  sealToken,
} from "@/integrations/google/token-store";

/** Google sends the person back here after they approve (or cancel) access. */
export async function GET(request: NextRequest) {
  const origin = publicOrigin(request);
  let returnTo: "home" | "integrations" = "integrations";
  const done = (result: string) => {
    const url = new URL(returnTo === "home" ? "/home" : "/admin?tab=integrations", origin);
    url.searchParams.set("google", result);
    const response = NextResponse.redirect(url);
    response.cookies.delete({ name: GOOGLE_OAUTH_COOKIE, path: "/api/integrations/google" });
    return response;
  };

  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  if (!isStaff(user.role)) return NextResponse.redirect(new URL(landingPath(user.role), origin));

  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  if (!client || !material) return done("not-configured");

  const params = request.nextUrl.searchParams;
  if (params.get("error")) return done("cancelled");

  const roundTrip = await openOAuth(request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value, material);
  if (roundTrip?.returnTo) returnTo = roundTrip.returnTo;
  const code = params.get("code");
  if (!roundTrip || !code || roundTrip.state !== params.get("state") || roundTrip.userId !== user.id) {
    return done("error");
  }

  let token;
  try {
    token = await exchangeCode({ client, code, codeVerifier: roundTrip.verifier, redirectUri: redirectUri(origin) });
  } catch {
    return done("error");
  }
  if (!hasRequiredScopes(token.scope)) return done("missing-scopes");
  if (!token.refresh_token) return done("error");

  const email = await createLiveGoogleAdapter(token.access_token).accountEmail();
  const secure = process.env.NODE_ENV === "production";
  const response = done("connected");
  response.cookies.set(
    GOOGLE_TOKEN_COOKIE,
    await sealToken(
      {
        userId: user.id,
        refreshToken: token.refresh_token,
        email,
        connectedAt: new Date().toISOString(),
        scope: token.scope,
      },
      material,
    ),
    { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: GOOGLE_TOKEN_MAX_AGE },
  );
  // Show the real account straight after connecting, for this browser session only.
  response.cookies.set(GOOGLE_VIEW_COOKIE, "live", { httpOnly: true, secure, sameSite: "lax", path: "/" });
  return response;
}
