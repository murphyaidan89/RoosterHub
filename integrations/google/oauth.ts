import "server-only";

import { z } from "zod";

/**
 * Google OAuth for one person connecting their own Gmail and Calendar.
 * Gmail is read-only: the hub can never send, delete or change email.
 * Calendar can read and change events, only when the person does it on the
 * Calendar page. Plain fetch against Google's documented endpoints.
 */

export const GMAIL_READ_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const CALENDAR_EVENTS_SCOPE = "https://www.googleapis.com/auth/calendar.events";
export const GOOGLE_SCOPES = [GMAIL_READ_SCOPE, CALENDAR_EVENTS_SCOPE] as const;

/** True when the saved connection may add, change and remove meetings. */
export function canEditCalendar(scope: string | undefined): boolean {
  return (scope ?? "").split(/\s+/).includes(CALENDAR_EVENTS_SCOPE);
}

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

export const CALLBACK_PATH = "/api/integrations/google/callback";

export type GoogleClient = { clientId: string; clientSecret: string };

/** The OAuth client from env, or null when the keys aren't set (the mock is used). */
export function googleClientFromEnv(): GoogleClient | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function redirectUri(origin: string): string {
  return process.env.GOOGLE_REDIRECT_URI?.trim() || `${origin}${CALLBACK_PATH}`;
}

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function randomToken(bytes = 32): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** PKCE S256 challenge for a verifier. */
export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export function buildAuthUrl(opts: {
  client: GoogleClient;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  loginHint?: string;
}): string {
  const params = new URLSearchParams({
    client_id: opts.client.clientId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    // offline + consent so Google returns a refresh token every time.
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state: opts.state,
    code_challenge: opts.codeChallenge,
    code_challenge_method: "S256",
  });
  if (opts.loginHint) params.set("login_hint", opts.loginHint);
  return `${AUTH_URL}?${params}`;
}

const tokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number().optional(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
});

export class GoogleAuthError extends Error {
  constructor(
    message: string,
    /** True when the refresh token is no longer valid and the person must reconnect. */
    readonly needsReconnect: boolean,
  ) {
    super(message);
    this.name = "GoogleAuthError";
  }
}

async function postToken(body: Record<string, string>, fetchImpl: typeof fetch) {
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    cache: "no-store",
  });
  const json: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = z.object({ error: z.string().optional() }).safeParse(json);
    const code = error.success ? error.data.error : undefined;
    throw new GoogleAuthError(`Google token endpoint: ${code ?? response.status}`, code === "invalid_grant");
  }
  return tokenResponseSchema.parse(json);
}

/** Checks Google granted both scopes (the person can untick them). */
export function hasRequiredScopes(scope: string | undefined): boolean {
  const granted = new Set((scope ?? "").split(/\s+/));
  return GOOGLE_SCOPES.every((s) => granted.has(s));
}

export async function exchangeCode(
  opts: { client: GoogleClient; code: string; codeVerifier: string; redirectUri: string },
  fetchImpl: typeof fetch = fetch,
) {
  return postToken(
    {
      client_id: opts.client.clientId,
      client_secret: opts.client.clientSecret,
      code: opts.code,
      code_verifier: opts.codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: opts.redirectUri,
    },
    fetchImpl,
  );
}

export async function refreshAccessToken(
  opts: { client: GoogleClient; refreshToken: string },
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const token = await postToken(
    {
      client_id: opts.client.clientId,
      client_secret: opts.client.clientSecret,
      refresh_token: opts.refreshToken,
      grant_type: "refresh_token",
    },
    fetchImpl,
  );
  return token.access_token;
}

/** Tells Google to cancel the hub's access. Best effort: the cookie is deleted either way. */
export async function revokeToken(token: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await fetchImpl(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

/**
 * The address the browser used to reach the hub (e.g. https://rooster-hub.vercel.app).
 * Taken from the Host headers, because `request.nextUrl.origin` can report the
 * server's own bind address, and Google needs the exact public callback URL.
 */
export function publicOrigin(request: { headers: Headers; nextUrl: URL }): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return request.nextUrl.origin;
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? request.nextUrl.protocol.replace(":", "");
  return `${proto}://${host.split(",")[0].trim()}`;
}
