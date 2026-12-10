import { describe, expect, it, vi } from "vitest";

import { buildMondayDemo, createMockMonday, hubTaskStatus, MONDAY_PROJECTS_BOARD, MONDAY_TASKS_BOARD } from "@/integrations/monday";
import { createLiveMonday, MONDAY_API_VERSION, MondayError } from "@/integrations/monday/live";
import { buildSeed } from "@/lib/db/seed";
import type { Project, Task } from "@/lib/db/types";
import { describePlan, planSync, type SyncPlan } from "@/lib/monday/sync";

const NOW = new Date("2026-12-07T10:00:00Z");

describe("Monday demo boards", () => {
  const seed = buildSeed(NOW);
  const [projects, tasks] = buildMondayDemo(seed);

  it("mirrors the hub's projects and the tasks of every live project", () => {
    expect(projects.name).toBe(MONDAY_PROJECTS_BOARD);
    expect(tasks.name).toBe(MONDAY_TASKS_BOARD);
    expect(projects.groups.flatMap((group) => group.items)).toHaveLength(seed.projects.length);
    const live = new Set(seed.projects.filter((row) => row.stage !== "wrapped").map((row) => row.id));
    const hubTasks = seed.tasks.filter((row) => live.has(row.projectId)).length;
    expect(tasks.groups.flatMap((group) => group.items)).toHaveLength(hubTasks + 2);
  });

  it("never carries money, rates or internal notes (staff and portals can see Monday items)", () => {
    const text = JSON.stringify([projects, tasks]);
    expect(text).not.toMatch(/[€£]|budget|cost|margin|rate/i);
    for (const task of seed.tasks.filter((row) => row.notes)) expect(text).not.toContain(task.notes!);
  });

  it("maps Monday status labels to hub statuses", () => {
    expect(hubTaskStatus("Done")).toBe("done");
    expect(hubTaskStatus("Working on it")).toBe("in_progress");
    expect(hubTaskStatus("Stuck")).toBe("blocked");
    expect(hubTaskStatus("")).toBe("todo");
    expect(hubTaskStatus(undefined)).toBe("todo");
  });
});

describe("Sync from Monday", () => {
  async function planFor(projects: Project[], tasks: Task[]) {
    const seed = buildSeed(NOW);
    const monday = createMockMonday(NOW);
    const boards = await monday.boards();
    const items = (await Promise.all(boards.map((board) => monday.items(board.id)))).flat();
    return planSync({ boards, items, projects, tasks, people: seed.profiles });
  }

  function apply(plan: SyncPlan, projects: Project[], tasks: Task[]) {
    const p = projects.map((row) => ({ ...row, mondayId: plan.linkProjects.find((link) => link.projectId === row.id)?.mondayId ?? row.mondayId }));
    const t = tasks.map((row) => ({
      ...row,
      mondayId: plan.linkTasks.find((link) => link.taskId === row.id)?.mondayId ?? row.mondayId,
      status: plan.updateTasks.find((change) => change.taskId === row.id)?.to ?? row.status,
    }));
    for (const task of plan.newTasks) t.push({ ...t[0], id: `new-${task.mondayId}`, ...task, start: null, parentId: null, dependsOn: null, notes: null, lastConfirmedAt: null, snoozedUntil: null });
    return { projects: p, tasks: t };
  }

  it("links every project and task, takes Monday's status, and adds Monday-only tasks", async () => {
    const seed = buildSeed(NOW);
    const plan = await planFor(seed.projects, seed.tasks);
    // Kilbrannagh summer film already carries its Monday ID in the starting records.
    expect(plan.linkProjects.map((row) => row.projectId)).not.toContain("pr-kil-summer");
    expect(plan.linkProjects).toHaveLength(seed.projects.length - 1);
    expect(plan.updateTasks).toEqual([expect.objectContaining({ taskId: "t-6", from: "todo", to: "in_progress" })]);
    expect(plan.newTasks.map((row) => row.title)).toEqual(expect.arrayContaining(["Order branded tee markers for the shoot", "Confirm finish-line camera position with the organisers"]));
    expect(plan.newTasks.every((row) => row.assigneeId)).toBe(true);
    expect(plan.unmatched).toEqual([]);
    expect(describePlan(plan)).toMatch(/new tasks added/);
  });

  it("never duplicates: a second sync changes nothing", async () => {
    const seed = buildSeed(NOW);
    const first = await planFor(seed.projects, seed.tasks);
    const after = apply(first, seed.projects, seed.tasks);
    const second = await planFor(after.projects, after.tasks);
    expect(second.linkProjects).toEqual([]);
    expect(second.linkTasks).toEqual([]);
    expect(second.newTasks).toEqual([]);
    expect(second.updateTasks).toEqual([]);
    expect(describePlan(second)).toBe("Everything already matches Monday.");
  });

  it("lists items whose project isn't in the hub instead of guessing", () => {
    const plan = planSync({
      boards: [{ id: "1", name: "Old projects", kind: "projects", items: 1, url: null, updatedAt: null }],
      items: [{ id: "9", boardId: "1", name: "Somebody else's job", group: null, url: null, updatedAt: null, columns: {} }],
      projects: [],
      tasks: [],
      people: [],
    });
    expect(plan.unmatched).toEqual([{ board: "Old projects", item: "Somebody else's job" }]);
  });
});

describe("Live Monday adapter", () => {
  function fakeFetch(handler: (query: string, variables: Record<string, unknown>) => unknown, status = 200) {
    return vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(handler(body.query, body.variables)), { status });
    }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  }

  it("sends the token and pins the API version", async () => {
    const fetchImpl = fakeFetch(() => ({ data: { me: { name: "Aoife" }, account: { name: "Rooster", slug: "rooster" } } }));
    const account = await createLiveMonday("secret-token", fetchImpl).account();
    expect(account).toEqual({ name: "Rooster", slug: "rooster", userName: "Aoife" });
    const init = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit;
    expect(init.headers).toMatchObject({ Authorization: "secret-token", "API-Version": MONDAY_API_VERSION });
  });

  it("explains a rejected token in plain words", async () => {
    const adapter = createLiveMonday("bad", fakeFetch(() => ({}), 401));
    await expect(adapter.account()).rejects.toThrow(MondayError);
    await expect(adapter.account()).rejects.toThrow(/didn't accept the token/);
  });

  it("reads every page of a board's items, keyed by column title", async () => {
    const fetchImpl = fakeFetch((query) => {
      if (query.includes("columns")) return { data: { boards: [{ id: "5", columns: [{ id: "status", title: "Status" }] }] } };
      if (query.includes("next_items_page")) return { data: { next_items_page: { cursor: null, items: [{ id: "2", name: "Two", url: null, updated_at: null, group: { title: "G" }, column_values: [{ id: "status", text: "Done" }] }] } } };
      return { data: { boards: [{ items_page: { cursor: "abc", items: [{ id: "1", name: "One", url: "https://x.monday.com/boards/5/pulses/1", updated_at: null, group: { title: "G" }, column_values: [{ id: "status", text: "Stuck" }] }] } }] } };
    });
    const items = await createLiveMonday("t", fetchImpl).items("5");
    expect(items.map((item) => [item.id, item.columns.status])).toEqual([
      ["1", "Stuck"],
      ["2", "Done"],
    ]);
  });

  it("fills Monday once: boards already there are skipped, new ones get columns, groups and items", async () => {
    const queries: string[] = [];
    let nextId = 100;
    const fetchImpl = fakeFetch((query, variables) => {
      queries.push(query);
      if (query.includes("boards(limit")) return { data: { boards: [{ id: "1", name: MONDAY_PROJECTS_BOARD, items_count: 12, url: "u", updated_at: null, type: "board" }] } };
      if (query.includes("create_board")) return { data: { create_board: { id: "200", url: "https://x.monday.com/boards/200" } } };
      if (query.includes("create_column")) return { data: { create_column: { id: `col_${nextId++}` } } };
      if (query.includes("create_group")) return { data: { create_group: { id: `grp_${nextId++}` } } };
      if (query.includes("create_item")) {
        expect(query).toContain("create_labels_if_missing: true");
        return { data: Object.fromEntries(Object.keys(variables).filter((key) => key.startsWith("n")).map((key) => [`i${key.slice(1)}`, { id: "1" }])) };
      }
      if (query.includes("groups")) return { data: { boards: [{ groups: [{ id: "topics", title: "Group Title" }] }] } };
      return { data: { delete_group: { id: "topics" } } };
    });
    const specs = buildMondayDemo(buildSeed(NOW));
    const result = await createLiveMonday("t", fetchImpl).createBoards(specs);
    expect(result.skipped).toEqual([MONDAY_PROJECTS_BOARD]);
    expect(result.created).toEqual([{ name: MONDAY_TASKS_BOARD, url: "https://x.monday.com/boards/200", items: specs[1].groups.flatMap((group) => group.items).length }]);
    expect(queries.filter((query) => query.includes("create_board"))).toHaveLength(1);
    expect(queries.some((query) => query.includes("delete_group"))).toBe(true);
  });
});
