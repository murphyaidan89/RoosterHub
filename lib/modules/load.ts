import "server-only";

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { parseBuildPlan, parseModuleMarkdown, type Milestone, type ModuleDoc } from "./parse";

const DOCS_DIR = path.join(process.cwd(), "docs");

let modulesCache: Map<string, ModuleDoc> | undefined;
let milestonesCache: Milestone[] | undefined;

/** All module specs, keyed by file id ("05-projects"). Read once per server. */
export function loadModules(): Map<string, ModuleDoc> {
  if (modulesCache && process.env.NODE_ENV === "production") return modulesCache;
  const dir = path.join(DOCS_DIR, "modules");
  const entries = readdirSync(dir)
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) => {
      const id = file.replace(/\.md$/, "");
      return [id, parseModuleMarkdown(id, readFileSync(path.join(dir, file), "utf8"))] as const;
    });
  modulesCache = new Map(entries);
  return modulesCache;
}

export function loadModule(id: string): ModuleDoc {
  const doc = loadModules().get(id);
  if (!doc) throw new Error(`docs/modules/${id}.md not found`);
  return doc;
}

export function loadMilestones(): Milestone[] {
  if (milestonesCache && process.env.NODE_ENV === "production") return milestonesCache;
  milestonesCache = parseBuildPlan(readFileSync(path.join(DOCS_DIR, "build-plan.md"), "utf8"));
  return milestonesCache;
}
