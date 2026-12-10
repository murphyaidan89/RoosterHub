import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";

import { agentConfig, type AgentId } from "@/agents";
import type { Actor } from "@/lib/db/store";
import { getStore } from "@/lib/db";
import type { Approval, ApprovalKind } from "@/lib/db/types";
import { callModel, costCents } from "./router";

/**
 * Runs an agent: checks it isn't paused or over budget, calls the model (or
 * the mock), logs the run with tokens and cost in agent_runs, and, for level
 * 2 work, files the draft in the approval queue instead of acting on it.
 */
export type AgentDraft = {
  /** What the run produced, in a sentence, for the run log. */
  summary: string;
  /** The text the model is asked to improve on in live mode (and the mock output). */
  text?: string;
  /** When set, the output goes to the approval queue (level 2). */
  approval?: {
    kind: ApprovalKind;
    title: string;
    summary: string;
    payload: Record<string, unknown>;
    recordTable?: string;
    recordId?: string;
    projectId?: string | null;
    audience?: Approval["audience"];
    assigneeId?: string | null;
  };
};

export type RunResult = { ok: true; runId: string; approvalId: string | null; text: string; mock: boolean } | { ok: false; error: string };

function promptFor(id: string): string {
  try {
    return readFileSync(path.join(process.cwd(), "agents", id, "prompt.md"), "utf8");
  } catch {
    return "You are an assistant for a video production studio. Be concise and use Irish/UK English.";
  }
}

const monthStart = () => new Date().toISOString().slice(0, 7);

export async function runAgent(
  agentId: AgentId,
  actor: Actor,
  options: { trigger: "manual" | "schedule" | "event"; inputRef: string | null; prompt: string; draft: () => AgentDraft },
): Promise<RunResult> {
  const config = agentConfig(agentId);
  const store = getStore();
  const settings = (await store.systemList("agentSettings")).find((row) => row.agent === agentId);
  const paused = settings?.paused ?? false;
  const model = settings?.model ?? config.model;
  const budgetCents = settings?.monthlyBudget.amountCents ?? config.monthlyBudgetCents;
  const runs = (await store.systemList("agentRuns")).filter((run) => run.agent === agentId && run.date.startsWith(monthStart()));
  const spent = runs.reduce((sum, run) => sum + run.cost.amountCents, 0);

  if (paused) return { ok: false, error: `${config.name} is paused. Leadership can turn it back on in Admin → Agents.` };
  if (spent >= budgetCents) return { ok: false, error: `${config.name} has used its monthly budget, so it's paused until next month.` };

  const draft = options.draft();
  const result = await callModel({ system: promptFor(agentId), prompt: `${options.prompt}\n\nStarting draft:\n${draft.text ?? draft.summary}`, model }, () => draft.text ?? draft.summary, config.typicalTokens);
  const cents = result.mock ? costCents(model, config.typicalTokens) : costCents(model, result.tokens);
  const now = new Date().toISOString();
  const agentActor: Actor = { viewer: actor.viewer, name: `${config.name} (AI)`, type: "agent" };

  const level = Math.max(config.level, config.touchesMoneyOrMessages && draft.approval ? 2 : 1);
  const needsApproval = Boolean(draft.approval) && level >= 2;

  const run = await store.systemInsert(agentActor, "agentRuns", {
    agent: agentId,
    agentName: config.name,
    trigger: options.trigger,
    date: now.slice(0, 10),
    startedAt: now,
    finishedAt: now,
    status: needsApproval ? "awaiting_approval" : "succeeded",
    model,
    mock: result.mock,
    inputRef: options.inputRef,
    output: draft.summary,
    tokens: result.tokens,
    cost: { amountCents: cents, currency: "EUR" },
    approvalId: null,
    requestedBy: options.trigger === "manual" ? actor.viewer.id : null,
  });

  let approvalId: string | null = null;
  if (needsApproval && draft.approval) {
    const payload = { ...draft.approval.payload };
    if (!result.mock && typeof payload.message === "string") payload.message = result.text;
    const approval = await store.systemInsert(agentActor, "approvals", {
      agent: agentId,
      runId: run.id,
      kind: draft.approval.kind,
      title: draft.approval.title,
      summary: draft.approval.summary,
      payload,
      recordTable: draft.approval.recordTable ?? null,
      recordId: draft.approval.recordId ?? null,
      projectId: draft.approval.projectId ?? null,
      audience: draft.approval.audience ?? "staff",
      assigneeId: draft.approval.assigneeId ?? actor.viewer.id,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      aiGenerated: true,
    });
    approvalId = approval.id;
    await store.systemUpdate(agentActor, "agentRuns", run.id, { approvalId });
  }

  // Budget alert at 80%.
  if (spent < budgetCents * 0.8 && spent + cents >= budgetCents * 0.8) {
    const leaders = (await store.systemList("profiles")).filter((profile) => profile.role === "leadership");
    for (const leader of leaders) {
      await store.systemInsert(agentActor, "notifications", {
        userId: leader.id,
        kind: "agent",
        title: `${config.name} has used 80% of its monthly budget`,
        body: "It pauses automatically at 100%. Change the budget in Admin → Agents.",
        href: "/admin?tab=agents",
        readAt: null,
        aiGenerated: false,
      });
    }
  }

  return { ok: true, runId: run.id, approvalId, text: result.text, mock: result.mock };
}
