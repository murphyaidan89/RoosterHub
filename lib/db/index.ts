import "server-only";

import { isSupabaseConfigured } from "@/lib/env";
import { createMemoryStore } from "./memory-store";
import type { HubStore } from "./store";
import { createSupabaseStore } from "./supabase-store";

export type { Actor, HubStore } from "./store";
export { NotFoundError, PermissionError } from "./store";

let memory: HubStore | null = null;

/** Supabase when it's configured; otherwise the hub runs from server memory. */
export function getStore(): HubStore {
  if (isSupabaseConfigured()) return createSupabaseStore();
  memory ??= createMemoryStore();
  return memory;
}
