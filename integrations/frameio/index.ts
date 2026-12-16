import "server-only";

import { accessFor } from "@/lib/oauth/connections";
import { OAUTH_PROVIDERS, oauthClient } from "@/lib/oauth/providers";

/**
 * Frame.io (V4) behind an adapter. Review rounds store the Frame.io file id
 * and a review link; comments sync into review_comments. Connecting is
 * OAuth through Adobe, from Settings → Integrations.
 *
 * - Connected: signing off a cut makes a Frame.io share link for the file on
 *   the deliverable, and "Pull comments" copies its comments into the hub.
 * - Not connected: the Frame.io link pasted on the deliverable is used as the
 *   review link as it is.
 * - No Frame.io app set up at all (zero keys): the mock makes a stand-in link.
 */
export type FrameComment = { author: string; timecode: string; body: string };
export type ReviewLink = { id: string; url: string };

export interface FrameioAdapter {
  readonly live: boolean;
  createReviewLink(deliverable: { title: string; fileUrl: string | null }): Promise<ReviewLink>;
  comments(fileId: string): Promise<FrameComment[]>;
}

const API = "https://api.frame.io/v4";
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** The Frame.io file id in a link like https://next.frame.io/project/<project>/view/<file>. */
export function fileIdFromUrl(url: string | null | undefined): string | null {
  if (!url || !/frame\.io/i.test(url)) return null;
  const view = url.match(/\/(?:view|files?|player|reviews?\/[^/]+)\/([0-9a-f-]{36})/i);
  if (view) return view[1].toLowerCase();
  const ids = url.match(UUID);
  return ids?.length ? ids[ids.length - 1].toLowerCase() : null;
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export const mockFrameio: FrameioAdapter = {
  live: false,
  async createReviewLink(deliverable) {
    if (deliverable.fileUrl) return { id: fileIdFromUrl(deliverable.fileUrl) ?? `link-${Date.now().toString(36)}`, url: deliverable.fileUrl };
    const id = `fio-${Date.now().toString(36)}`;
    return { id, url: `https://app.frame.io/reviews/${slug(deliverable.title)}-${id.slice(-4)}` };
  },
  async comments() {
    return [];
  },
};

/** Frame.io set up in Vercel, but this browser hasn't connected: use pasted links only. */
const linkOnly: FrameioAdapter = {
  live: false,
  async createReviewLink(deliverable) {
    if (!deliverable.fileUrl) throw new Error("Paste the Frame.io link on the deliverable first, or connect Frame.io in Settings → Integrations.");
    return { id: fileIdFromUrl(deliverable.fileUrl) ?? `link-${Date.now().toString(36)}`, url: deliverable.fileUrl };
  },
  async comments() {
    throw new Error("Connect Frame.io in Settings → Integrations to pull comments.");
  },
};

async function call<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json", ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Frame.io said ${response.status} for ${path.split("?")[0].replace(UUID, ":id")}.`);
  return (await response.json()) as T;
}

/** After connecting: which Frame.io account to use (the first one the person belongs to). */
export async function describeFrameioAccount(token: string): Promise<{ label: string; meta: Record<string, string> } | null> {
  try {
    const accounts = await call<{ data: { id: string; display_name?: string; name?: string }[] }>(token, "/accounts");
    const account = accounts.data[0];
    if (!account) return null;
    return { label: account.display_name ?? account.name ?? "Frame.io account", meta: { accountId: account.id } };
  } catch (error) {
    console.error("Frame.io account lookup failed", error instanceof Error ? error.message : error);
    return null;
  }
}

function liveFrameio(token: string, accountId: string): FrameioAdapter {
  return {
    live: true,
    async createReviewLink(deliverable) {
      const fileId = fileIdFromUrl(deliverable.fileUrl);
      if (!fileId) throw new Error("Paste the Frame.io link to the cut on the deliverable first (open the file in Frame.io and copy the address).");
      const file = await call<{ data: { id: string; name: string; project_id: string } }>(token, `/accounts/${accountId}/files/${fileId}`);
      try {
        const share = await call<{ data: { id: string; short_url?: string } }>(token, `/accounts/${accountId}/projects/${file.data.project_id}/shares`, {
          method: "POST",
          body: JSON.stringify({ data: { name: `${deliverable.title} · review`, access: "public", asset_ids: [fileId], commenting_enabled: true, downloading_enabled: false } }),
        });
        if (share.data.short_url) return { id: fileId, url: share.data.short_url };
      } catch (error) {
        console.error("Frame.io share failed; using the file link", error instanceof Error ? error.message : error);
      }
      return { id: fileId, url: deliverable.fileUrl! };
    },
    async comments(fileId) {
      const result = await call<{ data: { text?: string; timestamp?: string | number | null; owner?: { name?: string } | null; completed_at?: string | null }[] }>(
        token,
        `/accounts/${accountId}/files/${fileId}/comments?include=owner&timestamp_as_timecode=true&page_size=100`,
      );
      return result.data
        .filter((row) => row.text && !row.completed_at)
        .map((row) => ({ author: row.owner?.name ?? "Frame.io", timecode: row.timestamp == null ? "" : String(row.timestamp), body: row.text! }));
    },
  };
}

export async function getFrameioAdapter(): Promise<FrameioAdapter> {
  if (!oauthClient(OAUTH_PROVIDERS.frameio)) return mockFrameio;
  const access = await accessFor("frameio").catch(() => null);
  if (!access?.meta.accountId) return linkOnly;
  return liveFrameio(access.token, access.meta.accountId);
}

/** Cheap check for pages (no token refresh): has this browser connected Frame.io? */
export async function frameioConnected(): Promise<boolean> {
  if (!oauthClient(OAUTH_PROVIDERS.frameio)) return false;
  const { readConnection } = await import("@/lib/oauth/connections");
  return Boolean((await readConnection("frameio"))?.meta.accountId);
}
