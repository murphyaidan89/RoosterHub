/**
 * Shapes the hub uses for Monday.com, kept apart from the API's own GraphQL
 * types so the mock and the live adapter return exactly the same thing.
 */

export type MondayAccount = {
  /** The Monday account's name, e.g. the agency's. */
  name: string;
  /** The account's web address prefix (<slug>.monday.com), when Monday gives it. */
  slug: string | null;
  /** Whose token the hub is using. */
  userName: string;
};

/** Which hub table a board feeds, worked out from its name. */
export type MondayBoardKind = "projects" | "tasks" | "other";

export type MondayBoard = {
  id: string;
  name: string;
  kind: MondayBoardKind;
  items: number;
  url: string | null;
  updatedAt: string | null;
};

export type MondayItem = {
  id: string;
  boardId: string;
  /** The board's name, when Monday sent it with the item (lookups by id). */
  boardName?: string;
  name: string;
  group: string | null;
  url: string | null;
  updatedAt: string | null;
  /** Column title (lower case) → the text Monday shows in that cell. */
  columns: Record<string, string>;
};

export type MondayColumnType = "status" | "text" | "date" | "timeline";

/** A cell value to write: text and status are plain strings, dates are YYYY-MM-DD. */
export type MondayCellValue = string | { from: string; to: string };

/** A board to create when filling Monday with the demo projects. */
export type MondayBoardSpec = {
  name: string;
  description: string;
  kind: MondayBoardKind;
  columns: { key: string; title: string; type: MondayColumnType }[];
  groups: {
    title: string;
    items: { name: string; values: Record<string, MondayCellValue | null> }[];
  }[];
};

export type MondaySeedResult = {
  created: { name: string; url: string | null; items: number }[];
  /** Boards that were already there, left as they are. */
  skipped: string[];
};

export interface MondayAdapter {
  /** True when a real Monday token is in use; false for the built-in sample boards. */
  readonly live: boolean;
  account(): Promise<MondayAccount>;
  boards(): Promise<MondayBoard[]>;
  items(boardId: string): Promise<MondayItem[]>;
  /** Looks up items by id, for showing a project's Monday item on its page. */
  itemsById(ids: string[]): Promise<MondayItem[]>;
  /** Creates each board that isn't there yet. Boards with the same name are skipped, so it's safe to run twice. */
  createBoards(specs: MondayBoardSpec[]): Promise<MondaySeedResult>;
  /**
   * Writes cells on an item, by column title (any case). Only status, text,
   * date and timeline columns are written; titles the board doesn't have are
   * skipped. `name` renames the item.
   */
  updateItem(itemId: string, values: Record<string, MondayCellValue | null>, name?: string): Promise<void>;
  /** Adds an item to a board, in the group with this title (made if missing). */
  createItem(boardId: string, groupTitle: string, name: string, values: Record<string, MondayCellValue | null>): Promise<{ id: string }>;
  /** The events a board already sends to the hub. */
  webhookEvents(boardId: string): Promise<string[]>;
  /** Asks Monday to send an event on this board to the hub. Monday checks the address straight away. */
  createWebhook(boardId: string, url: string, event: MondayWebhookEvent): Promise<void>;
}

/** The Monday events the hub listens to. Deleting an item in Monday never deletes anything in the hub. */
export const MONDAY_WEBHOOK_EVENTS = ["create_item", "change_column_value", "change_name"] as const;
export type MondayWebhookEvent = (typeof MONDAY_WEBHOOK_EVENTS)[number];

export function boardKind(name: string): MondayBoardKind {
  const lower = name.toLowerCase();
  if (lower.includes("task")) return "tasks";
  if (lower.includes("project")) return "projects";
  return "other";
}
