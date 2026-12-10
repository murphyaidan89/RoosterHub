import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "crew-finder",
  name: "Crew finder",
  purpose: "Searches the crew database by distance, role and availability, then public sources, and writes a crew report.",
  level: 2,
  touchesMoneyOrMessages: true,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 1500,
  tools: ["crew.read", "crewAvailability.read", "maps.distance", "web.search", "crewSearchResults.write"],
  owner: "Producers",
  typicalTokens: 11000,
};
