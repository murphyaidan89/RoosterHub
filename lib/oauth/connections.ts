import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

import { seal, unseal } from "@/integrations/google/token-store";
import { getSessionUser } from "@/lib/auth/session";
import { OAUTH_PROVIDERS, oauthClient, type OAuthProvider, type OAuthProviderKey } from "./providers";

/**
 * Where a connected service's tokens live: an encrypted, httpOnly cookie in
 * the browser of the person who connected it, bound to their hub user id
 * (the same approach as Google). Nothing goes into the database, the repo or
 * the logs. The key is derived from the service's client secret.
 */
export const tokenCookie = (key: OAuthProviderKey) => `rooster_${key}`;
export const oauthCookie = (key: OAuthProviderKey) => `rooster_${key}_oauth`;
export const TOKEN_MAX_AGE = 60 * 60 * 24 * 180;

const storedSchema = z.object({
  v: z.literal(1),
  userId: z.string(),
  refreshToken: z.string().min(1),
  accessToken: z.string().nullable(),
  /** Epoch ms when the access token stops working. */
  expiresAt: z.number(),
  /** Who or what was connected, e.g. the Frame.io account or Xero organisation. */
  label: z.string().nullable(),
  /** Service ids the adapter needs (Frame.io account id, Xero tenant id). */
  meta: z.record(z.string(), z.string()),
  connectedAt: z.string(),
});
export type StoredConnection = z.infer<typeof storedSchema>;

const roundTripSchema = z.object({ v: z.literal(1), userId: z.string(), state: z.string(), verifier: z.string() });

export function keyMaterial(provider: OAuthProvider): string | null {
  const client = oauthClient(provider);
  return client ? `rooster-${provider.key}-token-v1:${client.clientSecret}:${process.env.DEMO_SESSION_SECRET ?? ""}` : null;
}

export async function sealConnection(provider: OAuthProvider, value: Omit<StoredConnection, "v">): Promise<string | null> {
  const material = keyMaterial(provider);
  return material ? seal({ v: 1, ...value }, material) : null;
}

export async function openConnection(provider: OAuthProvider, sealed: string | undefined, userId: string): Promise<StoredConnection | null> {
  const material = keyMaterial(provider);
  if (!material) return null;
  const parsed = storedSchema.safeParse(await unseal(sealed, material));
  return parsed.success && parsed.data.userId === userId ? parsed.data : null;
}

export async function sealRoundTrip(provider: OAuthProvider, value: { userId: string; state: string; verifier: string }): Promise<string | null> {
  const material = keyMaterial(provider);
  return material ? seal({ v: 1, ...value }, material) : null;
}

export async function openRoundTrip(provider: OAuthProvider, sealed: string | undefined) {
  const material = keyMaterial(provider);
  if (!material) return null;
  const parsed = roundTripSchema.safeParse(await unseal(sealed, material));
  return parsed.success ? parsed.data : null;
}

export type TokenResponse = { access_token: string; refresh_token?: string; expires_in?: number; scope?: string; id_token?: string };

/** Code exchange and refresh share one call. */
export async function tokenRequest(provider: OAuthProvider, params: Record<string, string>): Promise<TokenResponse> {
  const client = oauthClient(provider);
  if (!client) throw new Error(`${provider.name} isn't set up yet.`);
  const body = new URLSearchParams(params);
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
  if (provider.clientAuth === "basic") headers.Authorization = `Basic ${Buffer.from(`${client.clientId}:${client.clientSecret}`).toString("base64")}`;
  else {
    body.set("client_id", client.clientId);
    body.set("client_secret", client.clientSecret);
  }
  const response = await fetch(provider.tokenUrl, { method: "POST", headers, body, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`${provider.name} sign-in failed (${response.status}).`);
  return (await response.json()) as TokenResponse;
}

/** Writes the cookie if we're somewhere that can (route handlers and server actions); pages can't, and that's fine. */
async function saveCookie(provider: OAuthProvider, value: StoredConnection) {
  const sealed = await sealConnection(provider, value);
  if (!sealed) return;
  try {
    (await cookies()).set(tokenCookie(provider.key), sealed, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TOKEN_MAX_AGE });
  } catch {
    // Called while rendering a page: the refreshed token is used for this request only.
  }
}

/** The signed-in person's connection to a service, if this browser has one. */
export async function readConnection(key: OAuthProviderKey): Promise<StoredConnection | null> {
  const provider = OAUTH_PROVIDERS[key];
  const user = await getSessionUser();
  if (!user) return null;
  return openConnection(provider, (await cookies()).get(tokenCookie(key))?.value, user.id);
}

/**
 * A working access token and the connection's ids, refreshing (and saving the
 * rotated refresh token) when needed. Null when not connected.
 */
export async function accessFor(key: OAuthProviderKey): Promise<{ token: string; meta: Record<string, string> } | null> {
  const provider = OAUTH_PROVIDERS[key];
  const stored = await readConnection(key);
  if (!stored) return null;
  if (stored.accessToken && stored.expiresAt > Date.now() + 60_000) return { token: stored.accessToken, meta: stored.meta };
  const fresh = await tokenRequest(provider, { grant_type: "refresh_token", refresh_token: stored.refreshToken });
  const next: StoredConnection = {
    ...stored,
    accessToken: fresh.access_token,
    refreshToken: fresh.refresh_token ?? stored.refreshToken,
    expiresAt: Date.now() + (fresh.expires_in ?? 1800) * 1000,
  };
  await saveCookie(provider, next);
  return { token: next.accessToken!, meta: next.meta };
}

export async function disconnect(key: OAuthProviderKey) {
  (await cookies()).delete({ name: tokenCookie(key), path: "/" });
}
