import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "ask-hub",
  name: "Ask the Hub",
  purpose: "Answers questions from hub data using the asker's own permissions, with links to the records used.",
  level: 1,
  touchesMoneyOrMessages: false,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 1500,
  tools: ["*.read (as the asker)"],
  owner: "Leadership & Ops",
  typicalTokens: 3000,
};
