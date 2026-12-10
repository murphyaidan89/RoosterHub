import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "deck",
  name: "Deck builder",
  purpose: "Writes the first draft of a project deck from a short brief: concept routes, mood, style, script and running order.",
  level: 2,
  touchesMoneyOrMessages: false,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 1500,
  tools: ["projects.read", "briefs.read", "knowledgeDocs.search", "deckSections.draft"],
  owner: "Creative lead",
  typicalTokens: 14000,
};
