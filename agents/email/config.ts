import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "email",
  name: "Email assistant",
  purpose: "Summarises inbox threads, links them to clients and projects, and drafts replies for a person to edit and send.",
  level: 2,
  touchesMoneyOrMessages: true,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 1000,
  tools: ["emailThreads.read", "clients.read", "projects.read", "emailThreads.draft"],
  owner: "Leadership & Ops",
  typicalTokens: 2800,
};
