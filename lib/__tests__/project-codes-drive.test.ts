import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { createLiveDrive, folderIdFromUrl, mockDrive } from "@/integrations/google/drive";
import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import { isMissingColumn, toDb, withoutLateColumns } from "@/lib/db/mapping";
import { createMemoryStore, resetMemoryStoreForTests } from "@/lib/db/memory-store";
import { RESEEDED } from "@/lib/db/registry";
import { seedPayload } from "@/lib/db/seed-payload";
import {
  DEFAULT_DRIVE_TEMPLATE,
  fillPattern,
  folderForKind,
  normaliseFolders,
  projectFileName,
  projectFolderName,
  readDriveTemplate,
  shortProjectName,
} from "@/lib/drive/template";
import { isProjectCode, newProjectCode, projectTitle } from "@/lib/projects/code";

describe("project codes", () => {
  it("are M, the year and four digits, never one already taken", () => {
    const taken = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const code = newProjectCode(taken);
      expect(isProjectCode(code)).toBe(true);
      expect(taken.has(code)).toBe(false);
      taken.add(code);
    }
  });

  it("still finds the last free code when random picks keep colliding", () => {
    const at = new Date("2026-12-17T12:00:00Z");
    const taken = Array.from({ length: 8999 }, (_, i) => `M26-${1000 + i}`);
    expect(newProjectCode(taken, () => 0, at)).toBe("M26-9999");
    // In January the year moves on and the numbers start fresh.
    expect(newProjectCode(taken, () => 0, new Date("2027-01-02T09:00:00Z"))).toBe("M27-1000");
    // Late on New Year's Eve is still the old year in Dublin.
    expect(newProjectCode([], () => 0, new Date("2026-12-31T23:30:00Z"))).toBe("M26-1000");
  });

  it("goes in front of the project name", () => {
    expect(projectTitle({ name: "Kilbrannagh · Summer film", code: "M26-4821" })).toBe("M26-4821 · Kilbrannagh · Summer film");
    expect(projectTitle({ name: "Kilbrannagh · Summer film", code: null })).toBe("Kilbrannagh · Summer film");
  });
});

describe("project codes in the store", () => {
  const viewer = (role: Role) => ({ id: demoUserForRole(role).id, role });
  const actor = (role: Role) => ({ viewer: viewer(role), name: demoUserForRole(role).fullName, type: "person" as const });
  let store = createMemoryStore(() => new Date("2026-12-17T10:00:00Z"));
  beforeEach(() => {
    resetMemoryStoreForTests();
    store = createMemoryStore(() => new Date("2026-12-17T10:00:00Z"));
  });

  it("every starting project has its own code", async () => {
    const projects = await store.list(viewer("leadership"), "projects");
    const codes = projects.map((row) => row.code);
    expect(codes.every(isProjectCode)).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("a new project gets a fresh code", async () => {
    const [first] = await store.list(viewer("leadership"), "projects");
    const rest: Record<string, unknown> = { ...first };
    for (const key of ["id", "createdAt", "updatedAt", "createdBy", "updatedBy", "actorType", "code"]) delete rest[key];
    const made = await store.insert(actor("employee"), "projects", { ...(rest as typeof first), name: "Test · New" });
    expect(isProjectCode(made.code)).toBe(true);
    const others = (await store.list(viewer("leadership"), "projects")).filter((row) => row.id !== made.id).map((row) => row.code);
    expect(others).not.toContain(made.code);
  });

  it("only Leadership can change a code", async () => {
    const [first] = await store.list(viewer("leadership"), "projects");
    await expect(store.update(actor("employee"), "projects", first.id, { code: "M26-0000" })).rejects.toThrow();
    await expect(store.update(actor("leadership"), "projects", first.id, { code: "M26-1111" })).resolves.toMatchObject({ code: "M26-1111" });
  });

  it("clients see their project's code (it's on their invoices)", async () => {
    const mine = await store.list(viewer("client"), "projects");
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((row) => isProjectCode(row.code))).toBe(true);
  });

  it("workspace settings: the team reads them, only Leadership changes them, nobody outside sees them", async () => {
    await store.insert(actor("leadership"), "workspaceSettings", { key: "driveTemplate", value: DEFAULT_DRIVE_TEMPLATE });
    expect(await store.list(viewer("employee"), "workspaceSettings")).toHaveLength(1);
    await expect(store.insert(actor("employee"), "workspaceSettings", { key: "other", value: {} })).rejects.toThrow();
    for (const role of ["freelance", "client"] as const) expect(await store.list(viewer(role), "workspaceSettings")).toEqual([]);
  });

  it("restoring the starting records keeps workspace settings", async () => {
    await store.insert(actor("leadership"), "workspaceSettings", { key: "driveTemplate", value: DEFAULT_DRIVE_TEMPLATE });
    await store.reset(actor("leadership"));
    expect(await store.list(viewer("leadership"), "workspaceSettings")).toHaveLength(1);
    expect(RESEEDED("workspaceSettings")).toBe(false);
    expect(Object.keys(seedPayload())).not.toContain("workspace_settings");
  });
});

describe("columns added by a patch", () => {
  it("aren't sent when empty, and can be dropped for a database without them", () => {
    expect(toDb("projects", { name: "X", code: null })).not.toHaveProperty("code");
    expect(toDb("projects", { name: "X", code: "M26-1234" })).toHaveProperty("code", "M26-1234");
    expect(withoutLateColumns("projectFiles", { label: "a", drive_url: "https://x" })).toEqual({ label: "a" });
    expect(isMissingColumn({ code: "PGRST204", message: "Could not find the 'code' column of 'projects' in the schema cache" })).toBe(true);
    expect(isMissingColumn({ code: "23505", message: "duplicate key" })).toBe(false);
  });
});

describe("Drive folder template", () => {
  const project = { code: "M26-4821", name: "Kilbrannagh · Summer membership film", startDate: "2027-03-01" };

  it("names the project folder and files with the code", () => {
    expect(projectFolderName(DEFAULT_DRIVE_TEMPLATE, project, "Kilbrannagh Golf Club")).toBe("M26-4821 · Kilbrannagh Golf Club · Summer membership film");
    expect(projectFileName(DEFAULT_DRIVE_TEMPLATE, project, "Kilbrannagh Golf Club", "brief", "brief_v3 FINAL.PDF")).toBe("M26-4821 · Brief · brief_v3 FINAL.pdf");
    expect(projectFileName(DEFAULT_DRIVE_TEMPLATE, project, "Kilbrannagh Golf Club", "reference", "img.jpg", "Mood: golden hour")).toBe("M26-4821 · Reference · Mood golden hour.jpg");
  });

  it("drops the separator of an empty placeholder", () => {
    expect(fillPattern("{code} · {client} · {project}", { code: null, client: "Harbour House", project: "Dining reels" })).toBe("Harbour House · Dining reels");
    expect(fillPattern("{year}_{code}_{project}", { code: "M26-1000", client: "", project: "Reels", year: "2027" })).toBe("2027_M26-1000_Reels");
  });

  it("keeps the project's own name, without the client in front", () => {
    expect(shortProjectName("Kilbrannagh · Summer film", "Kilbrannagh Golf Club")).toBe("Summer film");
    expect(shortProjectName("Spring launch", "Glenmara")).toBe("Spring launch");
  });

  it("tidies folder paths and adds missing parents", () => {
    expect(normaliseFolders([{ path: " 02 Pre / Call: sheets/ ", holds: ["call_sheet"] }, { path: "02 Pre", holds: ["doc"] }])).toEqual([
      { path: "02 Pre", holds: ["doc"] },
      { path: "02 Pre/Call sheets", holds: ["call_sheet"] },
    ]);
  });

  it("sends each kind of file to its folder", () => {
    expect(folderForKind(DEFAULT_DRIVE_TEMPLATE, "brief")).toBe("01 Brief & Docs");
    expect(folderForKind(DEFAULT_DRIVE_TEMPLATE, "reference")).toBe("01 Brief & Docs/References");
    expect(folderForKind(DEFAULT_DRIVE_TEMPLATE, "contract")).toBe("02 Pre-production/Contracts & releases");
    expect(folderForKind({ ...DEFAULT_DRIVE_TEMPLATE, folders: [{ path: "Docs", holds: ["doc"] }] }, "contract")).toBe("Docs");
  });

  it("falls back to the standard layout when the saved one can't be read", () => {
    expect(readDriveTemplate(undefined)).toEqual(DEFAULT_DRIVE_TEMPLATE);
    expect(readDriveTemplate({ rootName: "" })).toEqual(DEFAULT_DRIVE_TEMPLATE);
  });
});

describe("Drive adapter", () => {
  it("reads folder ids from links, ignoring sample ones", () => {
    expect(folderIdFromUrl("https://drive.google.com/drive/folders/1AbC-d_9")).toBe("1AbC-d_9");
    expect(folderIdFromUrl("https://drive.google.com/drive/u/1/folders/xyz")).toBe("xyz");
    expect(folderIdFromUrl("https://drive.google.com/drive/folders/sample-pr-1")).toBeNull();
    expect(folderIdFromUrl("https://dropbox.com/x")).toBeNull();
  });

  it("the sample Drive works with no keys", async () => {
    const folder = await mockDrive.ensureProjectFolder({ rootName: "R", projectId: "pr-1", folderName: "M26-1 · X", folders: ["a"], existingFolderId: null });
    expect(folder.url).toContain("/folders/sample-pr-1");
  });

  it("live: makes the main folder, the project folder and each template folder once, then uploads into the right one", async () => {
    const made: { name: string; parents?: string[]; appProperties: Record<string, string> }[] = [];
    const calls: string[] = [];
    let uploadBody = "";
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url.split("?")[0]}`);
      if (url.includes("/upload/")) {
        uploadBody = Buffer.from(init!.body as Buffer).toString("utf8");
        return new Response(JSON.stringify({ id: "file-1", webViewLink: "https://drive.google.com/file/d/file-1/view" }));
      }
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        made.push(body);
        return new Response(JSON.stringify({ id: `id-${made.length}` }));
      }
      // Lists: answer from what's been made so far.
      const q = decodeURIComponent(new URL(url).searchParams.get("q") ?? "");
      const files = made
        .map((row, i) => ({ id: `id-${i + 1}`, name: row.name, appProperties: row.appProperties }))
        .filter((row) =>
          q.includes("projects-root") ? row.appProperties.rooster === "projects-root" : q.includes("roosterProjectFolder") ? row.appProperties.roosterProjectFolder === "pr-1" : row.appProperties.roosterProject === "pr-1",
        );
      return new Response(JSON.stringify({ files }));
    }) as typeof fetch;
    const drive = createLiveDrive("token", fetchImpl);
    const folders = ["01 Brief & Docs", "01 Brief & Docs/References", "02 Pre-production/Call sheets"];
    const first = await drive.ensureProjectFolder({ rootName: "Rooster Projects", projectId: "pr-1", folderName: "M26-4821 · K · Film", folders, existingFolderId: null });
    // Root, project folder, 01, 01/References, 02 (parent added), 02/Call sheets.
    expect(made.map((row) => row.name)).toEqual(["Rooster Projects", "M26-4821 · K · Film", "01 Brief & Docs", "02 Pre-production", "References", "Call sheets"]);
    expect(made[4].parents).toEqual(["id-3"]);
    expect(first).toMatchObject({ id: "id-2", url: "https://drive.google.com/drive/folders/id-2", created: 5 });

    // Running it again makes nothing new.
    const again = await drive.ensureProjectFolder({ rootName: "Rooster Projects", projectId: "pr-1", folderName: "M26-4821 · K · Film", folders, existingFolderId: null });
    expect(again.created).toBe(0);
    expect(made).toHaveLength(6);

    const uploaded = await drive.uploadFile({ projectId: "pr-1", projectFolderId: "id-2", folderPath: "01 Brief & Docs/References", name: "M26-4821 · Reference · Mood.jpg", bytes: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" });
    expect(uploaded.url).toBe("https://drive.google.com/file/d/file-1/view");
    expect(uploadBody).toContain('"parents":["id-5"]');
    expect(uploadBody).toContain("M26-4821 · Reference · Mood.jpg");
  });
});
