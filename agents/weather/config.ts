import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "weather",
  name: "Weather watch",
  purpose: "Checks the forecast 72 and 24 hours before each outdoor shoot and recommends moving to the backup date if limits are breached.",
  level: 2,
  touchesMoneyOrMessages: true,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 500,
  tools: ["shootDays.read", "weather.forecast", "weatherChecks.write", "approvals.create"],
  schedule: "0 6 * * *",
  owner: "Producers",
  typicalTokens: 1800,
};
