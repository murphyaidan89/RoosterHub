import "server-only";

import { randomBytes } from "node:crypto";

/**
 * E-signature behind an adapter (CLAUDE.md rule 4). The built-in "hub"
 * provider needs no keys: the signer opens a private link on the hub's own
 * /sign page, reads the document, types their name and ticks to agree. The
 * hub records who signed, when and from which address. A paid service
 * (Dropbox Sign, DocuSign) can be added later as another provider here
 * without changing the screens.
 */
export type EsignProvider = "hub";

export interface EsignAdapter {
  readonly provider: EsignProvider;
  /** True when a paid signing service is connected. */
  readonly live: boolean;
  /** A secret for the signing link. Only the signer gets it. */
  newToken(): string;
  /** The link the signer opens. */
  signingUrl(token: string): string;
}

export function siteUrl(): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  return base.replace(/\/$/, "");
}

export const hubEsign: EsignAdapter = {
  provider: "hub",
  live: false,
  newToken: () => randomBytes(24).toString("base64url"),
  signingUrl: (token) => `${siteUrl()}/sign/${encodeURIComponent(token)}`,
};

export function getEsignAdapter(): EsignAdapter {
  return hubEsign;
}
