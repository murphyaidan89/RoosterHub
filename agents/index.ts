import { config as askHub } from "./ask-hub/config";
import { config as callSheet } from "./call-sheet/config";
import { config as crewFinder } from "./crew-finder/config";
import { config as deck } from "./deck/config";
import { config as digest } from "./digest/config";
import { config as email } from "./email/config";
import { config as estimate } from "./estimate/config";
import { config as growth } from "./growth/config";
import { config as invoiceChaser } from "./invoice-chaser/config";
import { config as reminders } from "./reminders/config";
import { config as reviewFeedback } from "./review-feedback/config";
import { config as taskAccuracy } from "./task-accuracy/config";
import { config as weather } from "./weather/config";
import type { AgentConfig } from "./types";

export type { AgentConfig } from "./types";

export const AGENTS: readonly AgentConfig[] = [
  digest,
  estimate,
  deck,
  crewFinder,
  weather,
  callSheet,
  reviewFeedback,
  reminders,
  taskAccuracy,
  email,
  invoiceChaser,
  growth,
  askHub,
];

export type AgentId =
  | "digest"
  | "estimate"
  | "deck"
  | "crew-finder"
  | "weather"
  | "call-sheet"
  | "review-feedback"
  | "reminders"
  | "task-accuracy"
  | "email"
  | "invoice-chaser"
  | "growth"
  | "ask-hub";

export function agentConfig(id: string): AgentConfig {
  const found = AGENTS.find((agent) => agent.id === id);
  if (!found) throw new Error(`Unknown agent ${id}`);
  return found;
}
