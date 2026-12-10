import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { getMondayAdapter, MONDAY_WEBHOOK_EVENTS, type MondayAdapter } from "@/integrations/monday";

/**
 * Monday's webhooks call /api/integrations/monday/webhook?key=… . The key is
 * worked out from the Monday token, so there is nothing extra to set up, and
 * it changes when the token does. Anyone without it is turned away.
 */
export const WEBHOOK_PATH = "/api/integrations/monday/webhook";

export function webhookKey(token = process.env.MONDAY_API_TOKEN?.trim() ?? ""): string | null {
  if (!token) return null;
  return createHmac("sha256", token).update("rooster-hub monday webhook").digest("hex").slice(0, 40);
}

export function isValidWebhookKey(given: string | null, token?: string): boolean {
  const expected = webhookKey(token);
  if (!expected || !given || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export function webhookUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}${WEBHOOK_PATH}?key=${webhookKey()}`;
}

/** The project and task boards, and whether each already sends every event the hub listens to. */
export async function autoSyncStatus(monday: MondayAdapter = getMondayAdapter()) {
  const boards = (await monday.boards()).filter((board) => board.kind !== "other");
  return Promise.all(
    boards.map(async (board) => {
      const events = new Set(await monday.webhookEvents(board.id));
      return { board, missing: MONDAY_WEBHOOK_EVENTS.filter((event) => !events.has(event)) };
    }),
  );
}

/** Asks Monday to send changes on every project and task board to this hub. Safe to run twice. */
export async function turnOnAutoSync(origin: string, monday: MondayAdapter = getMondayAdapter()) {
  const status = await autoSyncStatus(monday);
  const url = webhookUrl(origin);
  for (const { board, missing } of status) {
    for (const event of missing) await monday.createWebhook(board.id, url, event);
  }
  return status.map(({ board, missing }) => ({ board: board.name, added: missing.length }));
}
