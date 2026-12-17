/**
 * Where a connected Google account's refresh token lives: an encrypted,
 * httpOnly cookie in the browser of the person who connected it. It never
 * goes into the database, the repo or the logs, and it is bound to the hub
 * user who connected it, so switching role (or someone else signing in on
 * the same browser) shows the mock instead.
 *
 * AES-GCM via Web Crypto. The key is derived from GOOGLE_CLIENT_SECRET (a
 * server-only secret that must exist for the live adapter anyway) plus
 * DEMO_SESSION_SECRET when set.
 */

import { z } from "zod";

export const GOOGLE_TOKEN_COOKIE = "rooster_google";
/** Short-lived cookie for the OAuth round trip (state + PKCE verifier). */
export const GOOGLE_OAUTH_COOKIE = "rooster_google_oauth";
/** "live" or "sample": which data Home shows when an account is connected. */
export const GOOGLE_VIEW_COOKIE = "rooster_google_view";

/** Chrome caps cookies at 400 days; Google may expire the token sooner. */
export const GOOGLE_TOKEN_MAX_AGE = 60 * 60 * 24 * 180;
export const GOOGLE_OAUTH_MAX_AGE = 60 * 10;

const storedSchema = z.object({
  v: z.literal(1),
  userId: z.string(),
  refreshToken: z.string().min(1),
  email: z.string().nullable(),
  connectedAt: z.string(),
  /** Scopes Google granted. Connections from before 10/12/2026 have none saved and read the calendar only. */
  scope: z.string().optional(),
});
export type StoredGoogleToken = z.infer<typeof storedSchema>;

const oauthSchema = z.object({
  v: z.literal(1),
  userId: z.string(),
  state: z.string(),
  verifier: z.string(),
  /** Where to land afterwards: Settings → Integrations (default) or Home. */
  returnTo: z.enum(["integrations", "home"]).optional(),
});
export type OAuthRoundTrip = z.infer<typeof oauthSchema>;

export function defaultKeyMaterial(): string | null {
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientSecret) return null;
  return `rooster-google-token-v1:${clientSecret}:${process.env.DEMO_SESSION_SECRET ?? ""}`;
}

async function aesKey(material: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(material));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(value: unknown, material: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(value));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(material), plain));
  return `${Buffer.from(iv).toString("base64url")}.${Buffer.from(cipher).toString("base64url")}`;
}

export async function unseal(sealed: string | undefined, material: string): Promise<unknown> {
  if (!sealed) return null;
  const [ivPart, cipherPart, extra] = sealed.split(".");
  if (!ivPart || !cipherPart || extra !== undefined) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Buffer.from(ivPart, "base64url") },
      await aesKey(material),
      Buffer.from(cipherPart, "base64url"),
    );
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null;
  }
}

export async function sealToken(token: Omit<StoredGoogleToken, "v">, material: string): Promise<string> {
  return seal({ v: 1, ...token }, material);
}

/** The stored token if the cookie is genuine and belongs to `userId`, else null. */
export async function openToken(
  sealed: string | undefined,
  userId: string,
  material: string,
): Promise<StoredGoogleToken | null> {
  const parsed = storedSchema.safeParse(await unseal(sealed, material));
  if (!parsed.success || parsed.data.userId !== userId) return null;
  return parsed.data;
}

export async function sealOAuth(roundTrip: Omit<OAuthRoundTrip, "v">, material: string): Promise<string> {
  return seal({ v: 1, ...roundTrip }, material);
}

export async function openOAuth(sealed: string | undefined, material: string): Promise<OAuthRoundTrip | null> {
  const parsed = oauthSchema.safeParse(await unseal(sealed, material));
  return parsed.success ? parsed.data : null;
}
