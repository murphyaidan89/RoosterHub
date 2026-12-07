import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "growth",
  name: "Growth",
  purpose: "Prompts seasonal rebooking eight weeks ahead and suggests tier upgrades with the price difference.",
  level: 2,
  touchesMoneyOrMessages: true,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 500,
  tools: ["clients.read", "projects.read", "packages.read", "approvals.create"],
  schedule: "0 8 * * 1",
  owner: "Leadership & Ops",
  typicalTokens: 3000,
};
