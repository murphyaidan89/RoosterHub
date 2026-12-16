/**
 * OAuth apps the hub can connect to from Settings → Integrations (Google has its
 * own flow on Home). Each needs a client id and secret in the Vercel settings;
 * the redirect URL to register is <site address>/api/integrations/<key>/callback.
 */
export type OAuthProviderKey = "frameio" | "xero";

export type OAuthProvider = {
  key: OAuthProviderKey;
  name: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  clientIdEnv: string;
  clientSecretEnv: string;
  /** How the token endpoint wants the client credentials. */
  clientAuth: "basic" | "body";
  /** Who may connect it. */
  roles: ("leadership" | "employee")[];
};

export const OAUTH_PROVIDERS: Record<OAuthProviderKey, OAuthProvider> = {
  frameio: {
    key: "frameio",
    name: "Frame.io",
    // Frame.io (V4) signs in through Adobe.
    authorizeUrl: "https://ims-na1.adobelogin.com/ims/authorize/v2",
    tokenUrl: "https://ims-na1.adobelogin.com/ims/token/v3",
    scopes: ["openid", "email", "profile", "offline_access", "additional_info.roles"],
    clientIdEnv: "FRAMEIO_CLIENT_ID",
    clientSecretEnv: "FRAMEIO_CLIENT_SECRET",
    clientAuth: "body",
    roles: ["leadership", "employee"],
  },
  xero: {
    key: "xero",
    name: "Xero",
    authorizeUrl: "https://login.xero.com/identity/connect/authorize",
    tokenUrl: "https://identity.xero.com/connect/token",
    scopes: ["openid", "profile", "email", "offline_access", "accounting.invoices", "accounting.contacts"],
    clientIdEnv: "XERO_CLIENT_ID",
    clientSecretEnv: "XERO_CLIENT_SECRET",
    clientAuth: "basic",
    roles: ["leadership"],
  },
};

export function isOAuthProvider(key: string): key is OAuthProviderKey {
  return key in OAUTH_PROVIDERS;
}

export function oauthClient(provider: OAuthProvider): { clientId: string; clientSecret: string } | null {
  const clientId = process.env[provider.clientIdEnv]?.trim();
  const clientSecret = process.env[provider.clientSecretEnv]?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const callbackPath = (key: OAuthProviderKey) => `/api/integrations/${key}/callback`;
