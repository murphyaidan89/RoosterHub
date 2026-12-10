import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "reminders",
  name: "Reminders",
  purpose: "Nudges task owners two days before, on the morning of, and when a task goes overdue, inside the hub.",
  level: 3,
  touchesMoneyOrMessages: false,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 400,
  tools: ["tasks.read", "notifications.create"],
  schedule: "30 8 * * 1-5",
  owner: "Leadership & Ops",
  typicalTokens: 900,
};
