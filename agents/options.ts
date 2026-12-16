/** Choices for the Add agent form (Settings → Agents). Safe to import in the browser. */

/** Tools a custom agent can be given. Each one is a read; agents never send or spend on their own. */
export const CUSTOM_AGENT_TOOLS = [
  { id: "hub.read", label: "Read hub records", hint: "Projects, tasks, shoots, deliverables, crew and invoices, limited to what the person running it can see." },
  { id: "web.search", label: "Search the web", hint: "Grok looks things up on the public web and lists its sources." },
] as const;

/** Models the router can call today (xAI Grok). */
export const AGENT_MODELS = [
  { id: "xai:grok-4", label: "Grok 4 (best quality)" },
  { id: "xai:grok-4-fast-reasoning", label: "Grok 4 Fast (quicker, cheaper)" },
  { id: "xai:grok-3-mini", label: "Grok 3 Mini (cheapest)" },
] as const;
