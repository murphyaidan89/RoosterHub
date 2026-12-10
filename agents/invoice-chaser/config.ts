import { DEFAULT_MODEL, type AgentConfig } from "../types";

export const config: AgentConfig = {
  id: "invoice-chaser",
  name: "Invoice follow-up",
  purpose: "Drafts polite reminders for overdue invoices on a schedule. Nothing is sent until someone approves it.",
  level: 2,
  touchesMoneyOrMessages: true,
  model: DEFAULT_MODEL,
  monthlyBudgetCents: 400,
  tools: ["invoices.read", "clients.read", "approvals.create"],
  schedule: "0 10 * * 2",
  owner: "Leadership & Ops",
  typicalTokens: 1500,
};
