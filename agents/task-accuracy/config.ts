import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "task-accuracy",
  name: "Task accuracy",
  purpose: "Spots tasks that look out of date and asks the owner to confirm. Never changes a status on its own.",
  level: 1,
  touchesMoneyOrMessages: false,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 600,
  tools: ["tasks.read", "reviewRounds.read", "checkIns.read", "notifications.create"],
  schedule: "0 9 * * 1,5",
  owner: "Leadership & Ops",
  typicalTokens: 2500,
};
