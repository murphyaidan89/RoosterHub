import "server-only";

import { savedViewsFor, type Hub } from "@/lib/hub";
import { DataView } from "./data-view";
import type { DataViewProps } from "./types";

/**
 * Server wrapper for the shared table: attaches the person's saved views for
 * this table key and decides editing rights (staff edit; the store's access
 * rules still check every change).
 */
export async function TableBlock({ hub, ...props }: { hub: Hub } & Omit<DataViewProps, "savedViews">) {
  const savedViews = await savedViewsFor(hub, props.tableKey);
  return <DataView canEdit={hub.isStaff} {...props} savedViews={savedViews} />;
}
