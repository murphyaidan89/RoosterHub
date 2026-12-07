import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "review-feedback",
  name: "Review feedback",
  purpose: "Groups client comments from a Frame.io round into a tidy editor task list.",
  level: 2,
  touchesMoneyOrMessages: false,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 800,
  tools: ["reviewComments.read", "tasks.draft"],
  owner: "Post lead",
  typicalTokens: 5000,
};
