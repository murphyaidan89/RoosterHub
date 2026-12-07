import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "call-sheet",
  name: "Call sheet",
  purpose: "Builds the call sheet from the shoot day, crew, location, weather and running order for the producer to review and send.",
  level: 2,
  touchesMoneyOrMessages: true,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 600,
  tools: ["shootDays.read", "crewBookings.read", "locations.read", "weather.forecast", "callSheets.draft"],
  owner: "Producers",
  typicalTokens: 4000,
};
