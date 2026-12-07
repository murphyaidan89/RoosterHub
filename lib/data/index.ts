import { getStore } from "@/lib/db";
import { createStoreSource } from "./store-source";
import type { HubDataSource } from "./source";

export type { HubDataSource, Viewer } from "./source";

/** The data source the dashboards read, backed by the hub's store. */
export function getDataSource(): HubDataSource {
  return createStoreSource(getStore());
}
