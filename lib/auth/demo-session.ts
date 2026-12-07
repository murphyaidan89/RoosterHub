/**
 * Signed cookie session used only when no Supabase project is configured
 * (e.g. a Vercel preview before the database exists). It holds a demo user id
 * and an HMAC so the role can't be changed by editing the cookie. Uses Web
 * Crypto so it works in the proxy as well as in server code.
 */

export const DEMO_SESSION_COOKIE = "rooster_demo_session";
export const DEMO_SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

/** Fallback for local development only; set DEMO_SESSION_SECRET anywhere shared. */
const DEV_SECRET = "rooster-local-dev-secret-change-me";

function secret(): string {
  return process.env.DEMO_SESSION_SECRET || DEV_SECRET;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hmac(value: string, key: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(value)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Cookie value: `<userId>.<issuedAt>.<signature>`. */
export async function signDemoSession(userId: string, issuedAt = Date.now(), key = secret()): Promise<string> {
  const payload = `${userId}.${issuedAt}`;
  return `${payload}.${await hmac(payload, key)}`;
}

/** Returns the user id if the cookie is genuine and not expired. */
export async function verifyDemoSession(
  value: string | undefined,
  now = Date.now(),
  key = secret(),
): Promise<string | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [userId, issuedAtRaw, signature] = parts;
  const issuedAt = Number(issuedAtRaw);
  if (!Number.isFinite(issuedAt)) return null;
  if (now - issuedAt > DEMO_SESSION_MAX_AGE * 1000 || issuedAt - now > 60_000) return null;
  const expected = await hmac(`${userId}.${issuedAtRaw}`, key);
  return safeEqual(signature, expected) ? userId : null;
}
