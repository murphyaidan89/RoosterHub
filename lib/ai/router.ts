import "server-only";

import { xai } from "@ai-sdk/xai";
import { generateText } from "ai";

/**
 * The model router (CLAUDE.md: Vercel AI SDK, xAI Grok by default). An
 * agent's config names a model as "provider:model"; with no API key for that
 * provider the agent runs in mock mode and returns its canned draft, so the
 * hub never breaks.
 */
export type ModelCall = { system: string; prompt: string; model: string };
export type ModelResult = { text: string; tokens: number; mock: boolean };

/** Approximate list prices per million tokens, euro cents (input, output blended). */
const PRICE_PER_MTOK_CENTS: Record<string, number> = { "xai:grok-4": 900, "xai:grok-4-fast": 120, "xai:grok-3-mini": 60 };

export function hasModelKey(model: string): boolean {
  const provider = model.split(":")[0];
  if (provider === "xai") return Boolean(process.env.XAI_API_KEY);
  return false;
}

export function costCents(model: string, tokens: number): number {
  const rate = PRICE_PER_MTOK_CENTS[model] ?? 900;
  return Math.max(1, Math.round((tokens / 1_000_000) * rate));
}

export async function callModel(call: ModelCall, mock: () => string, typicalTokens: number): Promise<ModelResult> {
  if (!hasModelKey(call.model)) return { text: mock(), tokens: typicalTokens, mock: true };
  const [provider, modelId] = call.model.split(":");
  if (provider !== "xai") return { text: mock(), tokens: typicalTokens, mock: true };
  try {
    const result = await generateText({ model: xai(modelId), system: call.system, prompt: call.prompt, maxOutputTokens: 2000 });
    const usage = result.usage as { totalTokens?: number; inputTokens?: number; outputTokens?: number } | undefined;
    const tokens = usage?.totalTokens ?? (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0);
    return { text: result.text, tokens: tokens || typicalTokens, mock: false };
  } catch (error) {
    console.error("Model call failed; using the canned draft instead", error);
    return { text: mock(), tokens: 0, mock: true };
  }
}
