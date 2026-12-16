import type { AutonomyLevel } from "@/lib/db/types";

/**
 * An agent is config, not plumbing (docs/architecture.md → AI layer):
 * a prompt, the tools it may use, an autonomy level, a model and a monthly
 * budget. New agents are a new folder with config.ts and prompt.md.
 */
export type AgentConfig = {
  id: string;
  name: string;
  /** One line for Settings → Agents. */
  purpose: string;
  /** 1 read and inform, 2 draft for approval, 3 act within limits. */
  level: AutonomyLevel;
  /** Outbound messages, money and rights are always level 2 (CLAUDE.md rule 2). */
  touchesMoneyOrMessages: boolean;
  /** Vercel AI SDK model id, e.g. "xai:grok-4". */
  model: string;
  /** Monthly budget in euro cents. Alert at 80%, pause at 100%. */
  monthlyBudgetCents: number;
  /** Tools (hub reads and writes) the agent is allowed to call. */
  tools: string[];
  /** Cron expression in Europe/Dublin, when it runs on a schedule. */
  schedule?: string;
  /** Owner role for questions about it. */
  owner: string;
  /** Typical tokens per run, used to estimate cost in mock mode. */
  typicalTokens: number;
};

export const DEFAULT_MODEL = "xai:grok-4";
