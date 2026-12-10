import { NextResponse, type NextRequest } from "next/server";

import { publicOrigin } from "@/integrations/google/oauth";
import { describeFrameioAccount } from "@/integrations/frameio";
import { describeXeroTenant } from "@/integrations/xero";
import { getSessionUser } from "@/lib/auth/session";
import { oauthCookie, openRoundTrip, sealConnection, tokenCookie, tokenRequest, TOKEN_MAX_AGE } from "@/lib/oauth/connections";
import { callbackPath, isOAuthProvider, OAUTH_PROVIDERS } from "@/lib/oauth/providers";

/** Frame.io (via Adobe) or Xero sends the person back here after they approve access. */
export async function GET(request: NextRequest, context: { params: Promise<{ service: string }> }) {
  const { service } = await context.params;
  const origin = publicOrigin(request);
  if (!isOAuthProvider(service)) return NextResponse.redirect(new URL("/admin?tab=integrations", origin));
  const provider = OAUTH_PROVIDERS[service];
  const done = (result: string) => {
    const url = new URL("/admin", origin);
    url.searchParams.set("tab", "integrations");
    url.searchParams.set(service, result);
    const response = NextResponse.redirect(url);
    response.cookies.delete({ name: oauthCookie(service), path: `/api/integrations/${service}` });
    return response;
  };

  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  const params = request.nextUrl.searchParams;
  if (params.get("error")) return done("cancelled");
  const roundTrip = await openRoundTrip(provider, request.cookies.get(oauthCookie(service))?.value);
  const code = params.get("code");
  if (!roundTrip || !code || roundTrip.state !== params.get("state") || roundTrip.userId !== user.id) return done("error");

  try {
    const token = await tokenRequest(provider, { grant_type: "authorization_code", code, redirect_uri: `${origin}${callbackPath(service)}`, code_verifier: roundTrip.verifier });
    if (!token.refresh_token) return done("error");
    const about = service === "frameio" ? await describeFrameioAccount(token.access_token) : await describeXeroTenant(token.access_token);
    if (!about) return done(service === "xero" ? "no-organisation" : "no-account");
    const sealed = await sealConnection(provider, {
      userId: user.id,
      refreshToken: token.refresh_token,
      accessToken: token.access_token,
      expiresAt: Date.now() + (token.expires_in ?? 1800) * 1000,
      label: about.label,
      meta: about.meta,
      connectedAt: new Date().toISOString(),
    });
    const response = done("connected");
    if (sealed) response.cookies.set(tokenCookie(service), sealed, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TOKEN_MAX_AGE });
    return response;
  } catch (error) {
    console.error(`${provider.name} connect failed`, error instanceof Error ? error.message : error);
    return done("error");
  }
}
