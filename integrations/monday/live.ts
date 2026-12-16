import {
  boardKind,
  type MondayAccount,
  type MondayAdapter,
  type MondayBoard,
  type MondayBoardSpec,
  type MondayCellValue,
  type MondayColumnType,
  type MondayItem,
  type MondaySeedResult,
  type MondayWebhookEvent,
} from "./types";

/**
 * Monday.com's GraphQL API (https://developer.monday.com/api-reference).
 * One token, sent as the Authorization header. The version is pinned so a
 * Monday release never changes the hub's behaviour without a code change.
 */
export const MONDAY_API_URL = "https://api.monday.com/v2";
export const MONDAY_API_VERSION = "2026-10";

export class MondayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MondayError";
  }
}

type Fetch = typeof fetch;

export function mondayClient(token: string, fetchImpl: Fetch = fetch) {
  return async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    let response: Response;
    try {
      response = await fetchImpl(MONDAY_API_URL, {
        method: "POST",
        headers: { Authorization: token, "Content-Type": "application/json", "API-Version": MONDAY_API_VERSION },
        body: JSON.stringify({ query, variables }),
        cache: "no-store",
      });
    } catch {
      throw new MondayError("Couldn't reach Monday.com. Check the connection and try again.");
    }
    if (response.status === 401 || response.status === 403) throw new MondayError("Monday.com didn't accept the token. Make a new one in Monday and update MONDAY_API_TOKEN in Vercel.");
    if (response.status === 429) throw new MondayError("Monday.com is limiting requests for a minute. Try again shortly.");
    let body: { data?: T; errors?: { message: string }[]; error_message?: string };
    try {
      body = await response.json();
    } catch {
      throw new MondayError(`Monday.com answered with an error (${response.status}).`);
    }
    const problem = body.errors?.[0]?.message ?? body.error_message;
    if (problem) throw new MondayError(`Monday.com said: ${problem}`);
    if (!response.ok || !body.data) throw new MondayError(`Monday.com answered with an error (${response.status}).`);
    return body.data;
  };
}

type RawColumnValue = { id: string; text: string | null; type?: string | null; column?: { title: string } | null };
type RawSubitem = { id: string; name: string; url: string | null; updated_at: string | null; column_values: RawColumnValue[] };
type RawItem = RawSubitem & {
  group: { title: string } | null;
  subitems?: RawSubitem[] | null;
  parent_item?: { id: string; board: { id: string; name: string } | null } | null;
};

const VALUE_FIELDS = "column_values { id text type column { title } }";
const ITEM_FIELDS = `id name url updated_at group { title } ${VALUE_FIELDS} subitems { id name url updated_at ${VALUE_FIELDS} }`;

function cells(values: RawColumnValue[]) {
  const columns: Record<string, string> = {};
  const types: Record<string, string> = {};
  for (const value of values) {
    const title = (value.column?.title ?? value.id).trim().toLowerCase();
    if (value.type) types[title] = value.type === "color" ? "status" : value.type;
    if (value.text) columns[title] = value.text;
  }
  return { columns, types };
}

/** One item, and its subitems after it (filed under the parent's board, with parentId set). */
function toItems(raw: RawItem, boardId: string, boardName?: string): MondayItem[] {
  const item: MondayItem = { id: String(raw.id), boardId, boardName, name: raw.name, group: raw.group?.title ?? null, url: raw.url, updatedAt: raw.updated_at, parentId: null, ...cells(raw.column_values) };
  const subitems = (raw.subitems ?? []).map((sub) => ({ id: String(sub.id), boardId, boardName, name: sub.name, group: null, url: sub.url, updatedAt: sub.updated_at, parentId: item.id, ...cells(sub.column_values) }));
  return [item, ...subitems];
}

/** Monday's JSON for one cell, by column type. */
export function cellJson(type: MondayColumnType, value: MondayCellValue): unknown {
  if (type === "status") return { label: String(value) };
  if (type === "date") return { date: String(value) };
  if (type === "timeline") return typeof value === "object" ? { from: value.from, to: value.to } : { from: value, to: value };
  return String(value);
}

export function createLiveMonday(token: string, fetchImpl: Fetch = fetch): MondayAdapter {
  const gql = mondayClient(token, fetchImpl);

  async function allBoards(): Promise<MondayBoard[]> {
    const boards: MondayBoard[] = [];
    for (let page = 1; page <= 10; page += 1) {
      const data = await gql<{ boards: { id: string; name: string; items_count: number | null; url: string; updated_at: string | null; type: string | null }[] }>(
        "query ($page: Int!) { boards(limit: 100, page: $page, state: active, order_by: used_at) { id name items_count url updated_at type } }",
        { page },
      );
      for (const board of data.boards) {
        // Subitem boards are read through their parent board; documents aren't boards.
        if (board.type && board.type !== "board") continue;
        boards.push({ id: String(board.id), name: board.name, kind: boardKind(board.name), items: board.items_count ?? 0, url: board.url, updatedAt: board.updated_at });
      }
      if (data.boards.length < 100) break;
    }
    return boards;
  }

  /** A board's writable columns, by lower-case title. */
  async function writableColumns(boardId: string): Promise<Map<string, { id: string; type: MondayColumnType }>> {
    const data = await gql<{ boards: { columns: { id: string; title: string; type: string }[] }[] }>("query ($id: [ID!]) { boards(ids: $id) { columns { id title type } } }", { id: [boardId] });
    const out = new Map<string, { id: string; type: MondayColumnType }>();
    for (const column of data.boards[0]?.columns ?? []) {
      const type = column.type === "color" ? "status" : column.type;
      if (type === "status" || type === "text" || type === "date" || type === "timeline") out.set(column.title.trim().toLowerCase(), { id: column.id, type });
    }
    return out;
  }

  function columnJson(columns: Map<string, { id: string; type: MondayColumnType }>, values: Record<string, MondayCellValue | null>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [title, value] of Object.entries(values)) {
      const column = columns.get(title.trim().toLowerCase());
      if (!column) continue;
      // An empty value clears the cell.
      out[column.id] = value === null || value === "" ? (column.type === "text" ? "" : {}) : cellJson(column.type, value);
    }
    return out;
  }

  async function updateItem(itemId: string, values: Record<string, MondayCellValue | null>, name?: string): Promise<void> {
    const found = await gql<{ items: { board: { id: string } | null }[] }>("query ($ids: [ID!]) { items(ids: $ids) { board { id } } }", { ids: [itemId] });
    const boardId = found.items[0]?.board?.id;
    if (!boardId) throw new MondayError("That Monday item no longer exists.");
    const columns = columnJson(await writableColumns(String(boardId)), values);
    if (name) columns.name = name;
    if (Object.keys(columns).length === 0) return;
    await gql(
      "mutation ($board: ID!, $item: ID!, $values: JSON!) { change_multiple_column_values(board_id: $board, item_id: $item, column_values: $values, create_labels_if_missing: true) { id } }",
      { board: String(boardId), item: itemId, values: JSON.stringify(columns) },
    );
  }

  return {
    live: true,

    async account(): Promise<MondayAccount> {
      const data = await gql<{ me: { name: string }; account: { name: string; slug: string | null } | null }>("query { me { name } account { name slug } }");
      return { name: data.account?.name ?? "Monday.com", slug: data.account?.slug ?? null, userName: data.me.name };
    },

    boards: allBoards,

    async items(boardId) {
      const first = await gql<{ boards: { items_page: { cursor: string | null; items: RawItem[] } }[] }>(
        `query ($id: [ID!]) { boards(ids: $id) { items_page(limit: 500) { cursor items { ${ITEM_FIELDS} } } } }`,
        { id: [boardId] },
      );
      const page = first.boards[0]?.items_page;
      if (!page) return [];
      const raw = [...page.items];
      let cursor = page.cursor;
      // A board of a few thousand items at most; stop well before anything silly.
      for (let guard = 0; cursor && guard < 20; guard += 1) {
        const next = await gql<{ next_items_page: { cursor: string | null; items: RawItem[] } }>(
          `query ($cursor: String!) { next_items_page(limit: 500, cursor: $cursor) { cursor items { ${ITEM_FIELDS} } } }`,
          { cursor },
        );
        raw.push(...next.next_items_page.items);
        cursor = next.next_items_page.cursor;
      }
      return raw.flatMap((item) => toItems(item, boardId));
    },

    async itemsById(ids) {
      if (ids.length === 0) return [];
      const data = await gql<{ items: (RawItem & { board: { id: string; name: string } | null })[] }>(
        `query ($ids: [ID!]) { items(ids: $ids, limit: 100) { ${ITEM_FIELDS} board { id name } parent_item { id board { id name } } } }`,
        { ids: ids.slice(0, 100) },
      );
      return data.items.map((raw) => {
        // A subitem is filed under its parent's board, so it's planned with it.
        const parent = raw.parent_item;
        if (parent) {
          return { ...toItems({ ...raw, subitems: [] }, String(parent.board?.id ?? ""), parent.board?.name)[0], group: null, parentId: String(parent.id) };
        }
        return toItems({ ...raw, subitems: [] }, String(raw.board?.id ?? ""), raw.board?.name)[0];
      });
    },

    async createBoards(specs: MondayBoardSpec[]): Promise<MondaySeedResult> {
      const existing = new Set((await allBoards()).map((board) => board.name.trim().toLowerCase()));
      const result: MondaySeedResult = { created: [], skipped: [] };

      for (const spec of specs) {
        if (existing.has(spec.name.trim().toLowerCase())) {
          result.skipped.push(spec.name);
          continue;
        }
        const board = await gql<{ create_board: { id: string; url: string | null } }>(
          "mutation ($name: String!, $description: String) { create_board(board_name: $name, board_kind: public, description: $description, empty: true) { id url } }",
          { name: spec.name, description: spec.description },
        );
        const boardId = String(board.create_board.id);

        // Columns, in order. Monday picks each column's id; keep them by our key.
        const columnIds = new Map<string, { id: string; type: MondayColumnType }>();
        for (const column of spec.columns) {
          const created = await gql<{ create_column: { id: string } }>(
            "mutation ($board: ID!, $title: String!, $type: ColumnType!) { create_column(board_id: $board, title: $title, column_type: $type) { id } }",
            { board: boardId, title: column.title, type: column.type },
          );
          columnIds.set(column.key, { id: created.create_column.id, type: column.type });
        }

        // Groups come out top-first when created in reverse.
        const groupIds = new Map<string, string>();
        for (const group of [...spec.groups].reverse()) {
          const created = await gql<{ create_group: { id: string } }>(
            "mutation ($board: ID!, $name: String!) { create_group(board_id: $board, group_name: $name) { id } }",
            { board: boardId, name: group.title },
          );
          groupIds.set(group.title, created.create_group.id);
        }

        // Items, ten to a request.
        let count = 0;
        const all = spec.groups.flatMap((group) => group.items.map((item) => ({ group: groupIds.get(group.title)!, item })));
        for (let start = 0; start < all.length; start += 10) {
          const batch = all.slice(start, start + 10);
          const variables: Record<string, unknown> = { board: boardId };
          const fields = batch.map(({ group, item }, index) => {
            const values: Record<string, unknown> = {};
            for (const [key, value] of Object.entries(item.values)) {
              const column = columnIds.get(key);
              if (column && value !== null && value !== "") values[column.id] = cellJson(column.type, value);
            }
            variables[`n${index}`] = item.name;
            variables[`g${index}`] = group;
            variables[`v${index}`] = JSON.stringify(values);
            return `i${index}: create_item(board_id: $board, group_id: $g${index}, item_name: $n${index}, column_values: $v${index}, create_labels_if_missing: true) { id }`;
          });
          const declarations = batch.map((_, index) => `$n${index}: String!, $g${index}: String, $v${index}: JSON`).join(", ");
          await gql(`mutation ($board: ID!, ${declarations}) { ${fields.join(" ")} }`, variables);
          count += batch.length;
        }

        // Tidy away any starter group Monday added to the new board.
        try {
          const groups = await gql<{ boards: { groups: { id: string; title: string }[] }[] }>("query ($id: [ID!]) { boards(ids: $id) { groups { id title } } }", { id: [boardId] });
          const ours = new Set(groupIds.values());
          for (const group of groups.boards[0]?.groups ?? []) {
            if (!ours.has(group.id)) await gql("mutation ($board: ID!, $group: String!) { delete_group(board_id: $board, group_id: $group) { id } }", { board: boardId, group: group.id });
          }
        } catch {
          // Cosmetic only: an extra empty group is harmless.
        }

        result.created.push({ name: spec.name, url: board.create_board.url, items: count });
      }
      return result;
    },

    updateItem,

    async createItem(boardId, groupTitle, name, values) {
      let groupId: string | undefined;
      if (groupTitle) {
        const groups = await gql<{ boards: { groups: { id: string; title: string }[] }[] }>("query ($id: [ID!]) { boards(ids: $id) { groups { id title } } }", { id: [boardId] });
        groupId = groups.boards[0]?.groups.find((group) => group.title.trim().toLowerCase() === groupTitle.trim().toLowerCase())?.id;
      }
      if (groupTitle && !groupId) {
        const created = await gql<{ create_group: { id: string } }>("mutation ($board: ID!, $name: String!) { create_group(board_id: $board, group_name: $name) { id } }", { board: boardId, name: groupTitle });
        groupId = created.create_group.id;
      }
      const item = await gql<{ create_item: { id: string } }>(
        "mutation ($board: ID!, $group: String, $name: String!, $values: JSON) { create_item(board_id: $board, group_id: $group, item_name: $name, column_values: $values, create_labels_if_missing: true) { id } }",
        { board: boardId, group: groupId, name, values: JSON.stringify(columnJson(await writableColumns(boardId), values)) },
      );
      return { id: String(item.create_item.id) };
    },

    async createSubitem(parentItemId, name, values) {
      const created = await gql<{ create_subitem: { id: string } }>(
        "mutation ($parent: ID!, $name: String!) { create_subitem(parent_item_id: $parent, item_name: $name, create_labels_if_missing: true) { id } }",
        { parent: parentItemId, name },
      );
      const id = String(created.create_subitem.id);
      // Subitems have their own columns; write them by title once it exists.
      await updateItem(id, values);
      return { id };
    },

    async webhookEvents(boardId) {
      const data = await gql<{ webhooks: { event: string }[] }>("query ($board: ID!) { webhooks(board_id: $board) { id event } }", { board: boardId });
      return data.webhooks.map((hook) => hook.event);
    },

    async createWebhook(boardId, url, event: MondayWebhookEvent) {
      await gql("mutation ($board: ID!, $url: String!, $event: WebhookEventType!) { create_webhook(board_id: $board, url: $url, event: $event) { id } }", { board: boardId, url, event });
    },
  };
}
