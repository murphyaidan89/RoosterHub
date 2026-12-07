import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "estimate",
  name: "Estimate drafter",
  purpose: "Drafts estimate lines from the brief, package tier and rate card, and flags lines that usually run over.",
  level: 2,
  touchesMoneyOrMessages: true,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 800,
  tools: ["leads.read", "rateCard.read", "packages.read", "estimates.draft"],
  owner: "Leadership & Ops",
  typicalTokens: 6000,
};
