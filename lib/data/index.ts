import { createSampleSource } from "./sample-source";
import type { HubDataSource } from "./source";

export type { HubDataSource, Viewer } from "./source";

/**
 * The data source for this request. Until M1 there is no database, so this is
 * always the fictional sample data. M1 returns a Supabase-backed source here
 * when Supabase is configured, and keeps the sample source for zero-key demos.
 */
export function getDataSource(): HubDataSource {
  return createSampleSource();
}
