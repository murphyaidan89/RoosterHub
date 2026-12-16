import "server-only";

import { getStore } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import { formatDate } from "@/lib/dates";
import { optionLabel } from "@/lib/labels";
import { findAgent, type HubAgent } from "./agents";
import { agentReady, runAgent } from "./run";
import { generateLive } from "./router";

/**
 * "Run now" for agents that have no button of their own elsewhere in the hub:
 * Growth, Reminders, Task accuracy and every agent added from Settings → Agents.
 * The agent reads the records the person running it can see (and the web, if
 * it has that tool) and writes a report. It never sends, spends or changes
 * anything, so nothing here needs the approval queue.
 */
export const RUN_NOW_AGENTS = new Set(["growth", "reminders", "task-accuracy"]);

export function canRunNow(agent: HubAgent): boolean {
  return agent.custom || RUN_NOW_AGENTS.has(agent.id);
}

const iso = (days = 0) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

/** The report each built-in agent writes without a model, from the records alone. */
async function builtInReport(agent: HubAgent, actor: Actor): Promise<string> {
  const store = getStore();
  const viewer = actor.viewer;
  const [tasks, projects, clients, profiles] = await Promise.all([
    store.list(viewer, "tasks"),
    store.list(viewer, "projects"),
    store.list(viewer, "clients"),
    store.systemList("profiles"),
  ]);
  const projectName = (id: string) => projects.find((row) => row.id === id)?.name ?? "a project";
  const person = (id: string | null) => profiles.find((row) => row.id === id)?.fullName ?? "Unassigned";
  const open = tasks.filter((task) => task.status !== "done");

  if (agent.id === "reminders") {
    const late = open.filter((task) => task.due && task.due < iso());
    const soon = open.filter((task) => task.due && task.due >= iso() && task.due <= iso(2));
    if (!late.length && !soon.length) return "Nothing is due in the next two days and nothing is late.";
    return [
      ...(soon.length ? ["Due in the next two days:", ...soon.slice(0, 12).map((t) => `- ${person(t.assigneeId)}: ${t.title} (${projectName(t.projectId)}), due ${formatDate(t.due!)}`)] : []),
      ...(late.length ? ["Late:", ...late.slice(0, 12).map((t) => `- ${person(t.assigneeId)}: ${t.title} (${projectName(t.projectId)}), was due ${formatDate(t.due!)}`)] : []),
    ].join("\n");
  }

  if (agent.id === "task-accuracy") {
    const stale = open.filter((task) => (task.due && task.due < iso(-3)) || task.updatedAt.slice(0, 10) < iso(-7));
    if (!stale.length) return "Every open task looks current.";
    return ["These look out of date. A quick yes or no from each owner:", ...stale.slice(0, 15).map((t) => `- ${person(t.assigneeId)}: is "${t.title}" (${projectName(t.projectId)}) still "${optionLabel("taskStatus", t.status)}"?${t.due && t.due < iso() ? ` It was due ${formatDate(t.due)}.` : ""}`)].join("\n");
  }

  if (agent.id === "growth") {
    const lines = clients.map((client) => {
      const theirs = projects.filter((row) => row.clientId === client.id);
      if (!theirs.length || theirs.some((row) => row.stage !== "wrapped")) return null;
      const last = theirs.map((row) => row.endDate).sort().at(-1)!;
      return `- ${client.name}: last project wrapped ${formatDate(last)} and nothing is booked. Worth a seasonal rebooking conversation.`;
    }).filter(Boolean) as string[];
    return lines.length ? ["Clients with nothing booked:", ...lines.slice(0, 10)].join("\n") : "Every client with past work has something booked.";
  }

  return `${agent.name} needs the AI key to write its own report. Until then, here is what it can see:\n- ${projects.filter((row) => row.stage !== "wrapped").length} active projects\n- ${open.length} open tasks\n- ${clients.length} clients`;
}

export type RunNowResult = { ok: true; text: string; mock: boolean; sources: string[] } | { ok: false; error: string };

export async function runAgentNow(agentId: string, actor: Actor, instruction: string, trigger: "manual" | "schedule" = "manual"): Promise<RunNowResult> {
  const agent = await findAgent(agentId);
  if (!canRunNow(agent)) return { ok: false, error: `${agent.name} runs from its own page, not from here.` };
  const ready = await agentReady(agentId);
  if (!ready.ok) return ready;

  const readsHub = !agent.custom || agent.tools.includes("hub.read");
  const webSearch = agent.custom && agent.tools.includes("web.search");
  let records = "";
  if (readsHub) {
    const { answerQuestion } = await import("./ask");
    records = (await answerQuestion(actor, instruction || agent.purpose)).snapshot;
  }
  const fallback = await builtInReport(agent, actor);
  const task = instruction.trim() || `Do your usual job: ${agent.purpose}`;
  const live = await generateLive({
    model: ready.model,
    system: ready.system,
    webSearch,
    maxOutputTokens: 1500,
    prompt: `${task}\n\n${records ? `Records you can use (only what this person may see):\n${records}\n\n` : ""}Reply in short plain lines a busy producer can scan.`,
  });
  const text = live?.text.trim() || fallback;
  const run = await runAgent(agentId, actor, {
    trigger,
    inputRef: null,
    prompt: task,
    precomputed: live ? { text, tokens: live.tokens } : null,
    draft: () => ({ summary: text.slice(0, 1500), text }),
  });
  if (!run.ok) return run;
  return { ok: true, text: run.mock ? fallback : run.text, mock: run.mock, sources: live?.sources ?? [] };
}
