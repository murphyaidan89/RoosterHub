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
const PRICE_PER_MTOK_CENTS: Record<string, number> = { "xai:grok-4": 900, "xai:grok-4-fast": 120, "xai:grok-4-fast-reasoning": 120, "xai:grok-3-mini": 60 };

export function hasModelKey(model: string): boolean {
  const provider = model.split(":")[0];
  if (provider === "xai") return Boolean(process.env.XAI_API_KEY);
  return false;
}

/** True when the default AI provider is set up, so agents write live drafts. */
export function aiIsLive(): boolean {
  return Boolean(process.env.XAI_API_KEY);
}

export function costCents(model: string, tokens: number): number {
  const rate = PRICE_PER_MTOK_CENTS[model] ?? 900;
  return Math.max(1, Math.round((tokens / 1_000_000) * rate));
}

function usageTokens(usage: unknown, fallback: number): number {
  const u = usage as { totalTokens?: number; inputTokens?: number; outputTokens?: number } | undefined;
  return u?.totalTokens ?? ((u?.inputTokens ?? 0) + (u?.outputTokens ?? 0) || fallback);
}

/** The model id the default model maps to, e.g. "grok-4". AI_DEFAULT_MODEL overrides it. */
export function resolveModel(model: string): { provider: string; modelId: string } {
  const override = process.env.AI_DEFAULT_MODEL?.trim();
  const chosen = override ? (override.includes(":") ? override : `xai:${override}`) : model;
  const [provider, modelId] = chosen.split(":");
  return { provider, modelId: modelId || "grok-4" };
}

export async function callModel(call: ModelCall, mock: () => string, typicalTokens: number): Promise<ModelResult> {
  if (!hasModelKey(call.model)) return { text: mock(), tokens: typicalTokens, mock: true };
  const { provider, modelId } = resolveModel(call.model);
  if (provider !== "xai") return { text: mock(), tokens: typicalTokens, mock: true };
  try {
    const result = await generateText({ model: xai(modelId), system: call.system, prompt: call.prompt, maxOutputTokens: 2000 });
    return { text: result.text, tokens: usageTokens(result.usage, typicalTokens), mock: false };
  } catch (error) {
    console.error("Model call failed; using the canned draft instead", error);
    return { text: mock(), tokens: 0, mock: true };
  }
}

/**
 * A live model call for agents that need structured output (JSON) or the web.
 * Returns null when no key is set or the call fails, so the caller falls back
 * to its built-in draft.
 */
export async function generateLive(opts: {
  system: string;
  prompt: string;
  model?: string;
  /** Let the model search and read the public web (xAI server-side tool). */
  webSearch?: boolean;
  maxOutputTokens?: number;
}): Promise<{ text: string; tokens: number; sources: string[] } | null> {
  if (!aiIsLive()) return null;
  const { provider, modelId } = resolveModel(opts.model ?? "xai:grok-4");
  if (provider !== "xai") return null;
  try {
    const result = await generateText({
      model: xai.responses(modelId),
      system: opts.system,
      prompt: opts.prompt,
      maxOutputTokens: opts.maxOutputTokens ?? 3000,
      ...(opts.webSearch ? { tools: { web_search: xai.tools.webSearch() } } : {}),
    });
    const sources = (result.sources ?? [])
      .map((source) => ("url" in source && typeof source.url === "string" ? source.url : null))
      .filter((url): url is string => Boolean(url));
    return { text: result.text, tokens: usageTokens(result.usage, 0), sources };
  } catch (error) {
    console.error("Live model call failed; using the built-in draft instead", error);
    return null;
  }
}

/** Pulls the first JSON object or array out of a model reply (models sometimes wrap it in prose or fences). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[[{]/);
  if (start < 0) return null;
  const open = body[start];
  const close = open === "[" ? "]" : "}";
  const end = body.lastIndexOf(close);
  if (end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}
