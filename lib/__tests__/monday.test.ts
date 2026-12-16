import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildMondayDemo, createMockMonday, hubTaskStatus, MONDAY_PROJECTS_BOARD, MONDAY_TASKS_BOARD } from "@/integrations/monday";
import { createLiveMonday, MONDAY_API_VERSION, MondayError } from "@/integrations/monday/live";
import { buildSeed } from "@/lib/db/seed";
import type { Project, Task } from "@/lib/db/types";
import { boardKind, type MondayItem } from "@/integrations/monday/types";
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

/** Applies a plan to plain arrays, the way lib/monday/run.ts applies it to the store. */
function apply(plan: SyncPlan, projects: Project[], tasks: Task[]) {
  const p: Project[] = projects.map((row) => ({
    ...row,
    mondayId: plan.linkProjects.find((link) => link.projectId === row.id)?.mondayId ?? row.mondayId,
    ...plan.updateProjects.find((change) => change.id === row.id)?.patch,
  }));
  for (const project of plan.newProjects) {
    p.push({ ...projects[0], id: `new-${project.key}`, name: project.name, mondayId: project.key, clientId: "cl-new", producerId: project.producerId, stage: project.stage, health: project.health, startDate: project.startDate, endDate: project.endDate, nextMilestone: project.nextMilestone });
  }
  const t: Task[] = tasks.map((row) => ({
    ...row,
    mondayId: plan.linkTasks.find((link) => link.taskId === row.id)?.mondayId ?? row.mondayId,
    ...plan.updateTasks.find((change) => change.id === row.id)?.patch,
  }));
  for (const task of plan.newTasks) {
    t.push({
      ...tasks[0],
      id: `new-${task.mondayId}`,
      title: task.title,
      projectId: task.projectId ?? `new-${task.projectKey}`,
      parentId: task.parentMondayId ? `new-${task.parentMondayId}` : null,
      status: task.status,
      phase: task.phase,
      priority: task.priority,
      start: task.start,
      due: task.due,
      assigneeId: task.assigneeId,
      mondayId: task.mondayId,
      dependsOn: null,
      notes: null,
      lastConfirmedAt: null,
      snoozedUntil: null,
    });
  }
  return { projects: p, tasks: t };
}

describe("Sync from Monday", () => {
  async function planFor(projects: Project[], tasks: Task[]) {
    const seed = buildSeed(NOW);
    const monday = createMockMonday(NOW);
    const boards = await monday.boards();
    const items = (await Promise.all(boards.map((board) => monday.items(board.id)))).flat();
    return planSync({ boards, items, projects, tasks, people: seed.profiles });
  }

  it("links every project and task, takes Monday's status, and adds Monday-only tasks", async () => {
    const seed = buildSeed(NOW);
    const plan = await planFor(seed.projects, seed.tasks);
    // Kilbrannagh summer film already carries its Monday ID in the starting records.
    expect(plan.linkProjects.map((row) => row.projectId)).not.toContain("pr-kil-summer");
    expect(plan.linkProjects).toHaveLength(seed.projects.length - 1);
    expect(plan.updateTasks).toEqual([expect.objectContaining({ id: "t-6", patch: { status: "in_progress" }, changes: ["status"] })]);
    expect(plan.updateProjects).toEqual([]);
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
    expect(second.updateProjects).toEqual([]);
    expect(describePlan(second)).toBe("Everything already matches Monday.");
  });

  it("adds a project that's only in Monday, and lists tasks whose project it can't find", () => {
    const plan = planSync({
      boards: [{ id: "1", name: "Old projects", kind: "projects", items: 1, url: null, updatedAt: null }],
      items: [{ id: "9", boardId: "1", name: "Somebody else's job", group: null, url: null, updatedAt: null, columns: {} }],
      projects: [],
      tasks: [],
      people: [],
    });
    expect(plan.newProjects).toEqual([expect.objectContaining({ key: "9", name: "Somebody else's job", clientName: null })]);
    const orphan = planSync({
      boards: [{ id: "2", name: "Team tasks", kind: "tasks", items: 1, url: null, updatedAt: null }],
      items: [{ id: "8", boardId: "2", name: "Tidy the edit suite", group: "Nobody knows", url: null, updatedAt: null, columns: {} }],
      projects: [],
      tasks: [],
      people: [],
    });
    expect(orphan.unmatched).toEqual([{ board: "Team tasks", item: "Tidy the edit suite" }]);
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

describe("Changes made in Monday", () => {
  const seed = buildSeed(NOW);
  const tasksBoard = { id: "b2", name: MONDAY_TASKS_BOARD, kind: "tasks" as const, items: 1, url: null, updatedAt: null };
  const projectsBoard = { id: "b1", name: MONDAY_PROJECTS_BOARD, kind: "projects" as const, items: 1, url: null, updatedAt: null };
  const linked = seed.tasks.map((row) => (row.id === "t-2" ? { ...row, mondayId: "900" } : row));
  const cian = seed.profiles.find((row) => row.fullName === "Cian Doyle")!;
  const sinead = seed.profiles.find((row) => row.fullName === "Sinéad Walsh")!;

  it("a renamed, re-dated, reassigned task comes across", () => {
    const plan = planSync({
      boards: [tasksBoard],
      items: [{ id: "900", boardId: "b2", name: "Send call sheet (v2)", group: null, url: null, updatedAt: null, columns: { status: "Done", due: "2026-12-20", owner: sinead.fullName, priority: "Low" } }],
      projects: seed.projects,
      tasks: linked,
      people: seed.profiles,
    });
    expect(plan.updateTasks).toEqual([
      expect.objectContaining({ id: "t-2", patch: { title: "Send call sheet (v2)", status: "done", due: "2026-12-20", assigneeId: sinead.id, priority: "low" } }),
    ]);
    expect(cian.id).not.toBe(sinead.id);
  });

  it("the team's own statuses map back by label instead of becoming Not started", () => {
    const plan = planSync({
      boards: [tasksBoard],
      items: [{ id: "900", boardId: "b2", name: linked.find((row) => row.id === "t-2")!.title, group: null, url: null, updatedAt: null, columns: { status: "Waiting on client" } }],
      projects: seed.projects,
      tasks: linked,
      people: seed.profiles,
      extra: { taskStatus: [{ value: "waiting_on_client", label: "Waiting on client" }] },
    });
    expect(plan.updateTasks[0].patch).toEqual({ status: "waiting_on_client" });
  });

  it("a project's stage, health and next milestone come across; unknown labels are left alone", () => {
    const plan = planSync({
      boards: [projectsBoard],
      items: [{ id: "4412001", boardId: "b1", name: "Kilbrannagh · Summer membership film", group: null, url: null, updatedAt: null, columns: { stage: "Post", health: "Somewhere odd", "next milestone": "First cut" } }],
      projects: seed.projects,
      tasks: [],
      people: seed.profiles,
    });
    expect(plan.updateProjects).toEqual([expect.objectContaining({ id: "pr-kil-summer", patch: { stage: "post", nextMilestone: "First cut" } })]);
  });
});

describe("Hub edits go back to Monday", () => {
  async function setup() {
    const { createMemoryStore, resetMemoryStoreForTests } = await import("@/lib/db/memory-store");
    const { withMondayMirror } = await import("@/lib/monday/mirror");
    const { viaMonday } = await import("@/lib/monday/run");
    resetMemoryStoreForTests();
    const calls: { kind: string; args: unknown[] }[] = [];
    const fake = {
      ...createMockMonday(NOW),
      live: true,
      async boards() {
        return [{ id: "b2", name: MONDAY_TASKS_BOARD, kind: "tasks" as const, items: 0, url: null, updatedAt: null }];
      },
      async updateItem(...args: unknown[]) {
        calls.push({ kind: "update", args });
      },
      async createItem(...args: unknown[]) {
        calls.push({ kind: "create", args });
        return { id: "777" };
      },
    };
    const store = withMondayMirror(createMemoryStore(() => NOW), () => fake);
    const { demoUserForRole } = await import("@/lib/auth/demo-users");
    const lead = demoUserForRole("leadership");
    const actor = { viewer: { id: lead.id, role: "leadership" as const }, name: lead.fullName, type: "person" as const };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    return { store, calls, actor, settle, viaMonday };
  }

  it("a status change on a linked task updates its Monday item", async () => {
    const { store, calls, actor, settle } = await setup();
    await store.update(actor, "projects", "pr-kil-summer", { mondayId: "4412001" });
    await store.update(actor, "tasks", "t-1", { mondayId: "501" });
    calls.length = 0;
    await store.update(actor, "tasks", "t-1", { status: "done" });
    await settle();
    expect(calls).toEqual([{ kind: "update", args: ["501", expect.objectContaining({ status: "Done", project: "Kilbrannagh · Summer membership film" }), "Confirm backup date with Kilbrannagh"] }]);
  });

  it("changes that came from Monday, or that Monday doesn't show, aren't sent back", async () => {
    const { store, calls, actor, settle, viaMonday } = await setup();
    await store.update(actor, "tasks", "t-1", { mondayId: "501" });
    calls.length = 0;
    await store.update(viaMonday(actor), "tasks", "t-1", { status: "done" });
    await store.update(actor, "tasks", "t-1", { lastConfirmedAt: NOW.toISOString() });
    await settle();
    expect(calls).toEqual([]);
  });

  it("a new task on a project that's on Monday is added to the tasks board and linked", async () => {
    const { store, calls, actor, settle } = await setup();
    const task = await store.insert(actor, "tasks", {
      title: "Book the drone",
      projectId: "pr-kil-summer", // already on Monday in the starting records
      phase: "production",
      assigneeId: null,
      start: null,
      due: "2026-12-12",
      status: "todo",
      priority: "high",
      parentId: null,
      dependsOn: null,
      notes: null,
      lastConfirmedAt: null,
      snoozedUntil: null,
      mondayId: null,
    });
    await settle();
    expect(calls).toEqual([{ kind: "create", args: ["b2", "Kilbrannagh · Summer membership film", "Book the drone", expect.objectContaining({ status: "Not started", due: "2026-12-12", priority: "High" })] }]);
    expect((await store.get(actor.viewer, "tasks", task.id))?.mondayId).toBe("777");
  });
});

describe("Monday webhook key", () => {
  it("is tied to the token and refuses anything else", async () => {
    const { isValidWebhookKey, webhookKey } = await import("@/lib/monday/webhook");
    const key = webhookKey("token-a")!;
    expect(isValidWebhookKey(key, "token-a")).toBe(true);
    expect(isValidWebhookKey(key, "token-b")).toBe(false);
    expect(isValidWebhookKey(null, "token-a")).toBe(false);
    expect(isValidWebhookKey("short", "token-a")).toBe(false);
    expect(webhookKey("")).toBeNull();
  });
});

describe("Monday webhook endpoint", () => {
  it("echoes Monday's challenge with the right key and turns everyone else away", async () => {
    const { webhookKey } = await import("@/lib/monday/webhook");
    const { NextRequest } = await import("next/server");
    const { POST } = await import("@/app/api/integrations/monday/webhook/route");
    vi.stubEnv("MONDAY_API_TOKEN", "token-a");
    const call = (key: string, body: unknown) => POST(new NextRequest(`https://hub.example/api/integrations/monday/webhook?key=${key}`, { method: "POST", body: JSON.stringify(body) }));
    const ok = await call(webhookKey("token-a")!, { challenge: "abc" });
    expect(await ok.json()).toEqual({ challenge: "abc" });
    expect((await call("wrong", { challenge: "abc" })).status).toBe(401);
    const deleted = await call(webhookKey("token-a")!, { event: { type: "delete_pulse", pulseId: 5 } });
    expect(await deleted.json()).toEqual({ ok: true, ignored: true });
    vi.unstubAllEnvs();
  });
});

describe("Every Monday board comes in, whatever it's called", () => {
  const seed = buildSeed(NOW);
  const item = (over: Partial<MondayItem> & { id: string; boardId: string; name: string }): MondayItem => ({ group: null, url: null, updatedAt: null, columns: {}, types: {}, parentId: null, ...over });

  it("works out how each board comes in from its name", () => {
    expect(boardKind("Rooster · Projects")).toBe("projects");
    expect(boardKind("Client jobs 2027")).toBe("projects");
    expect(boardKind("Production schedule")).toBe("projects");
    expect(boardKind("Marketing calendar")).toBe("project");
    expect(boardKind("Team to-dos")).toBe("tasks");
    expect(boardKind("Office move")).toBe("project");
    expect(boardKind("Subitems of Client jobs")).toBe("other");
  });

  it("a board with any other name becomes one project; items are tasks and subitems are subtasks", () => {
    const boards = [{ id: "77", name: "Office move", kind: "project" as const, items: 2, url: null, updatedAt: null }];
    const items = [
      item({ id: "1", boardId: "77", name: "Book removal van", columns: { state: "Working on it", "go-live": "2026-12-20", who: "Cian Doyle" }, types: { state: "status", "go-live": "date", who: "people" } }),
      item({ id: "2", boardId: "77", name: "Pack the kit room", parentId: "1", columns: { state: "Done" }, types: { state: "status" } }),
    ];
    const plan = planSync({ boards, items, projects: seed.projects, tasks: seed.tasks, people: seed.profiles, today: "2026-12-07" });
    expect(plan.newProjects).toEqual([expect.objectContaining({ key: "board:77", name: "Office move", clientName: null, startDate: "2026-12-20", endDate: "2026-12-20" })]);
    expect(plan.newTasks).toEqual([
      expect.objectContaining({ mondayId: "1", projectKey: "board:77", parentMondayId: null, status: "in_progress", due: "2026-12-20", assigneeId: seed.profiles.find((row) => row.fullName === "Cian Doyle")!.id }),
      expect.objectContaining({ mondayId: "2", projectKey: "board:77", parentMondayId: "1", status: "done" }),
    ]);

    const after = apply(plan, seed.projects, seed.tasks);
    const again = planSync({ boards, items, projects: after.projects, tasks: after.tasks, people: seed.profiles, today: "2026-12-07" });
    expect(describePlan(again)).toBe("Everything already matches Monday.");
  });

  it("a jobs board brings each item in as a project with its client, producer and dates; subitems are its tasks", () => {
    const boards = [{ id: "88", name: "Client jobs", kind: "projects" as const, items: 1, url: null, updatedAt: null }];
    const items = [
      item({ id: "10", boardId: "88", name: "Seaview Hotel launch reel", columns: { client: "Seaview Hotel", lead: "Sinéad Walsh", dates: "2027-01-10 - 2027-02-01" }, types: { client: "text", lead: "people", dates: "timeline" } }),
      item({ id: "11", boardId: "88", name: "Recce the terrace", parentId: "10", columns: { status: "Stuck" }, types: { status: "status" } }),
    ];
    const plan = planSync({ boards, items, projects: seed.projects, tasks: seed.tasks, people: seed.profiles });
    expect(plan.newProjects).toEqual([
      expect.objectContaining({ key: "10", name: "Seaview Hotel launch reel", clientName: "Seaview Hotel", producerId: seed.profiles.find((row) => row.fullName === "Sinéad Walsh")!.id, startDate: "2027-01-10", endDate: "2027-02-01" }),
    ]);
    expect(plan.newTasks).toEqual([expect.objectContaining({ mondayId: "11", projectKey: "10", parentMondayId: null, status: "blocked" })]);
  });

  it("a webhook for one subitem finds its project through the parent", () => {
    const projects = seed.projects.map((row) => (row.id === "pr-ballyfane" ? { ...row, mondayId: "10" } : row));
    const plan = planSync({
      boards: [{ id: "88", name: "Client jobs", kind: "projects", items: 0, url: null, updatedAt: null }],
      items: [item({ id: "12", boardId: "88", name: "Order drone batteries", parentId: "10" })],
      projects,
      tasks: seed.tasks,
      people: seed.profiles,
    });
    expect(plan.newProjects).toEqual([]);
    expect(plan.newTasks).toEqual([expect.objectContaining({ mondayId: "12", projectId: "pr-ballyfane" })]);
  });
});
