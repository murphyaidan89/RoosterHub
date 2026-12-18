import "server-only";

import { withTitleCase } from "./title-case-store";
import { isSupabaseConfigured } from "@/lib/env";
import { withMondayMirror } from "@/lib/monday/mirror";
import { createMemoryStore } from "./memory-store";
import type { HubStore } from "./store";
import { createSupabaseStore } from "./supabase-store";

export type { Actor, HubStore } from "./store";
export { NotFoundError, PermissionError } from "./store";

let memory: HubStore | null = null;

/**
 * Supabase when it's configured; otherwise the hub runs from server memory.
 * Either way, task and project edits are sent on to Monday.com when it's
 * connected (lib/monday/mirror.ts).
 */
export function getStore(): HubStore {
  if (isSupabaseConfigured()) return withMondayMirror(withTitleCase(createSupabaseStore()));
  memory ??= withMondayMirror(withTitleCase(createMemoryStore()));
  return memory;
}
