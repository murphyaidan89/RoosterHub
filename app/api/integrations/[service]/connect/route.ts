import { NextResponse, type NextRequest } from "next/server";

import { codeChallenge, publicOrigin, randomToken } from "@/integrations/google/oauth";
import { getSessionUser } from "@/lib/auth/session";
import { landingPath } from "@/lib/auth/roles";
import { oauthCookie, sealRoundTrip } from "@/lib/oauth/connections";
import { callbackPath, isOAuthProvider, OAUTH_PROVIDERS, oauthClient } from "@/lib/oauth/providers";

/** Starts "Connect" for Frame.io or Xero from Settings → Integrations. */
export async function GET(request: NextRequest, context: { params: Promise<{ service: string }> }) {
  const { service } = await context.params;
  const origin = publicOrigin(request);
  const back = (result: string) => {
    const url = new URL("/admin", origin);
    url.searchParams.set("tab", "integrations");
    url.searchParams.set(service, result);
    return NextResponse.redirect(url);
  };
  if (!isOAuthProvider(service)) return NextResponse.redirect(new URL("/admin?tab=integrations", origin));
  const provider = OAUTH_PROVIDERS[service];
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  if (!provider.roles.includes(user.role as "leadership")) return NextResponse.redirect(new URL(landingPath(user.role), origin));
  const client = oauthClient(provider);
  if (!client) return back("not-configured");

  const state = randomToken();
  const verifier = randomToken(48);
  const url = new URL(provider.authorizeUrl);
  url.searchParams.set("client_id", client.clientId);
  url.searchParams.set("redirect_uri", `${origin}${callbackPath(service)}`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", provider.scopes.join(service === "frameio" ? "," : " "));
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", await codeChallenge(verifier));
  url.searchParams.set("code_challenge_method", "S256");

  const sealed = await sealRoundTrip(provider, { userId: user.id, state, verifier });
  const response = NextResponse.redirect(url);
  if (sealed) {
    response.cookies.set(oauthCookie(service), sealed, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: `/api/integrations/${service}`, maxAge: 600 });
  }
  return response;
}
