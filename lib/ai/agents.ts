import "server-only";

import { AGENTS, type AgentConfig } from "@/agents";
import { getStore } from "@/lib/db";
import type { CustomAgent } from "@/lib/db/types";

export { AGENT_MODELS, CUSTOM_AGENT_TOOLS } from "@/agents/options";

/**
 * Every agent the hub knows: the built-in ones (folders in /agents) plus the
 * ones Leadership adds from Settings → Agents (the customAgents table). A custom
 * agent carries its own instructions instead of a prompt.md file.
 */
export type HubAgent = AgentConfig & { custom: boolean; prompt?: string; recordId?: string };

export function fromCustom(row: CustomAgent): HubAgent {
  return {
    id: row.agentKey,
    name: row.name,
    purpose: row.purpose,
    level: row.level,
    touchesMoneyOrMessages: row.touchesMoneyOrMessages,
    model: row.model,
    monthlyBudgetCents: row.monthlyBudget.amountCents,
    tools: row.tools,
    owner: row.owner,
    typicalTokens: 2000,
    custom: true,
    prompt: row.prompt,
    recordId: row.id,
  };
}

/** Custom agents, or none if the table isn't there yet (a database set up before this feature). */
export async function customAgents(): Promise<HubAgent[]> {
  try {
    return (await getStore().systemList("customAgents")).map(fromCustom);
  } catch (error) {
    console.error("Couldn't load custom agents", error);
    return [];
  }
}

export async function allAgents(): Promise<HubAgent[]> {
  return [...AGENTS.map((agent) => ({ ...agent, custom: false })), ...(await customAgents())];
}

export async function findAgent(id: string): Promise<HubAgent> {
  const builtIn = AGENTS.find((agent) => agent.id === id);
  if (builtIn) return { ...builtIn, custom: false };
  const custom = (await customAgents()).find((agent) => agent.id === id);
  if (!custom) throw new Error(`Unknown agent ${id}`);
  return custom;
}
