import "server-only";

import { cookies } from "next/headers";

import type { SessionUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createLiveGoogleAdapter } from "./live";
import { mockGoogleAdapter } from "./mock";
import { canEditCalendar, GoogleAuthError, googleClientFromEnv, refreshAccessToken } from "./oauth";
import { defaultKeyMaterial, GOOGLE_TOKEN_COOKIE, GOOGLE_VIEW_COOKIE, openToken } from "./token-store";
import type { GoogleWorkspaceAdapter } from "./types";

export type { CalendarEvent, EmailSummary, GoogleWorkspaceAdapter } from "./types";

export type GoogleView = "live" | "sample";

export type GoogleConnection = {
  /** GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set, so connecting is possible. */
  configured: boolean;
  /** This user has connected an account in this browser. */
  connected: boolean;
  accountEmail: string | null;
  view: GoogleView;
  /** Meetings can be added, changed and removed (sample calendar, or a connection with calendar.events). */
  canEditCalendar: boolean;
  /** reconnect: Google no longer accepts the saved sign-in. unavailable: Google didn't answer. */
  problem: "reconnect" | "unavailable" | null;
};

/**
 * Which data Home shows when an account is connected. In demo mode it is the
 * sample data unless the person switched to their own account in this browser
 * session, so a real inbox never appears in a demo by accident.
 */
export function resolveView(cookieValue: string | undefined, demoMode: boolean): GoogleView {
  if (cookieValue === "live" || cookieValue === "sample") return cookieValue;
  return demoMode ? "sample" : "live";
}

/**
 * The Google adapter for this user: live when the keys are set, this user has
 * connected their account and chose to see it; otherwise the mock.
 */
export async function getGoogleWorkspace(
  user: SessionUser,
): Promise<{ adapter: GoogleWorkspaceAdapter; connection: GoogleConnection }> {
  const client = googleClientFromEnv();
  const material = defaultKeyMaterial();
  const base: GoogleConnection = {
    configured: Boolean(client && material),
    connected: false,
    accountEmail: null,
    view: "sample",
    problem: null,
    canEditCalendar: true,
  };
  if (!client || !material) return { adapter: mockGoogleAdapter, connection: base };

  const cookieStore = await cookies();
  const stored = await openToken(cookieStore.get(GOOGLE_TOKEN_COOKIE)?.value, user.id, material);
  if (!stored) return { adapter: mockGoogleAdapter, connection: base };

  const view = resolveView(cookieStore.get(GOOGLE_VIEW_COOKIE)?.value, env.demoMode);
  const connection: GoogleConnection = {
    ...base,
    connected: true,
    accountEmail: stored.email,
    view,
    canEditCalendar: view === "sample" || canEditCalendar(stored.scope),
  };
  if (view === "sample") return { adapter: mockGoogleAdapter, connection };

  try {
    const accessToken = await refreshAccessToken({ client, refreshToken: stored.refreshToken });
    return { adapter: createLiveGoogleAdapter(accessToken), connection };
  } catch (error) {
    const problem = error instanceof GoogleAuthError && error.needsReconnect ? "reconnect" : "unavailable";
    return { adapter: mockGoogleAdapter, connection: { ...connection, view: "sample", problem } };
  }
}
