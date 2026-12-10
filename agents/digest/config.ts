import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "digest",
  name: "Daily digest",
  purpose: "Ranks each person's top three priorities, next meetings and messages needing a reply every morning.",
  level: 1,
  touchesMoneyOrMessages: false,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 1000,
  tools: ["tasks.read", "shootDays.read", "emailThreads.read", "approvals.read", "google.calendar.read", "google.gmail.read"],
  schedule: "0 7 * * 1-5",
  owner: "Leadership & Ops",
  typicalTokens: 3500,
};
