import "server-only";

import type { TableName } from "@/lib/db/registry";
import { creatableTablesFor, savedViewsFor, type Hub } from "@/lib/hub";
import { PROJECT_ORDER, TASK_ORDER } from "@/lib/order";
import { DataView } from "./data-view";
import type { DataViewProps } from "./types";

/**
 * How projects and tasks behave in every table that shows them: closest date
 * first, tasks with subtasks and a done tick-box, and (tasks only) delete.
 * Pages can still override any of these.
 */
const TABLE_DEFAULTS: Partial<Record<TableName, (hub: Hub) => Partial<DataViewProps>>> = {
  tasks: (hub) => ({
    order: TASK_ORDER,
    parentField: "parentId",
    completeToggle: { key: "status", done: "done", open: "todo" },
    canDelete: hub.isStaff,
    noun: "task",
  }),
  projects: () => ({ order: PROJECT_ORDER, noun: "project" }),
};

/**
 * Server wrapper for the shared table: attaches the person's saved views for
 * this table key and decides editing rights (staff edit; the store's access
 * rules still check every change), including which dropdowns may add a new
 * client, location or contact (creatableTablesFor).
 */
export async function TableBlock({ hub, ...props }: { hub: Hub } & Omit<DataViewProps, "savedViews">) {
  const savedViews = await savedViewsFor(hub, props.tableKey);
  const creatableTables = creatableTablesFor(hub);
  const defaults = TABLE_DEFAULTS[props.table]?.(hub) ?? {};
  return <DataView canEdit={hub.isStaff} creatableTables={creatableTables} {...defaults} {...props} savedViews={savedViews} />;
}
