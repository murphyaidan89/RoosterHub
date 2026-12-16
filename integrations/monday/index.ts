/**
 * Monday.com behind an adapter, for the import and the sync while the team
 * moves over (docs/modules/16-admin.md).
 *
 * With MONDAY_API_TOKEN set, the hub reads the real Monday account. Without
 * it, the mock serves the demo boards built from the hub's own starting
 * records (./demo.ts), so Settings → Monday.com and "Sync from Monday" work
 * with zero keys.
 */
import { buildSeed } from "@/lib/db/seed";
import { buildMondayDemo } from "./demo";
import { createLiveMonday } from "./live";
import type { MondayAdapter, MondayBoard, MondayItem } from "./types";

export * from "./types";
export { buildMondayDemo, MONDAY_PROJECTS_BOARD, MONDAY_TASKS_BOARD, hubTaskStatus } from "./demo";
export { MondayError } from "./live";

/** Builds the sample account from the demo boards, with stable made-up ids. */
export function createMockMonday(now: Date = new Date()): MondayAdapter {
  const specs = buildMondayDemo(buildSeed(now));
  const updated = new Date(now.getTime() - 86400000).toISOString();
  const boards: MondayBoard[] = [];
  const items: MondayItem[] = [];
  specs.forEach((spec, specIndex) => {
    const boardId = String(4412000 + specIndex * 1000);
    let n = 0;
    for (const group of spec.groups) {
      for (const item of group.items) {
        n += 1;
        const columns: Record<string, string> = {};
        const types: Record<string, string> = {};
        for (const column of spec.columns) {
          types[column.title.toLowerCase()] = column.type;
          const value = item.values[column.key];
          if (value === null || value === undefined || value === "") continue;
          columns[column.title.toLowerCase()] = typeof value === "object" ? `${value.from} - ${value.to}` : value;
        }
        const id = String(Number(boardId) + n);
        items.push({ id, boardId, boardName: spec.name, name: item.name, group: group.title, url: null, updatedAt: updated, columns, types, parentId: null });
      }
    }
    boards.push({ id: boardId, name: spec.name, kind: spec.kind, items: n, url: null, updatedAt: updated });
  });

  return {
    live: false,
    async account() {
      return { name: "Built-in Monday boards", slug: null, userName: "the hub" };
    },
    async boards() {
      return boards;
    },
    async items(boardId) {
      return items.filter((item) => item.boardId === boardId);
    },
    async itemsById(ids) {
      const wanted = new Set(ids);
      return items.filter((item) => wanted.has(item.id));
    },
    async createBoards(input) {
      // The built-in account already holds the Rooster boards.
      return { created: [], skipped: input.map((spec) => spec.name) };
    },
    // The built-in boards are read-only: nothing is sent anywhere without a token.
    async updateItem() {},
    async createItem() {
      return { id: "" };
    },
    async createSubitem() {
      return { id: "" };
    },
    async webhookEvents() {
      return [];
    },
    async createWebhook() {},
  };
}

export const mockMonday: MondayAdapter = createMockMonday();

/** The live adapter when MONDAY_API_TOKEN is set, otherwise the sample account. */
export function getMondayAdapter(): MondayAdapter {
  const token = process.env.MONDAY_API_TOKEN?.trim();
  return token ? createLiveMonday(token) : mockMonday;
}
