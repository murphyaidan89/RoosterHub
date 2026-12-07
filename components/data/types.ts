import type { TableName } from "@/lib/db/registry";
import type { OptionSet } from "@/lib/labels";

/**
 * Serialisable descriptions of a table's fields, sent from a server page to
 * the shared DataView. The server has already scoped the rows; these only
 * say how to show and edit them.
 */
export type FieldType =
  | "text"
  | "longtext"
  | "number"
  | "date"
  | "datetime"
  | "select"
  | "ref"
  | "money"
  | "bool"
  | "tags"
  | "url";

export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
  /** For select: an option set from lib/labels. */
  options?: OptionSet;
  /** For ref: id → label, and where a linked record lives. */
  refLabels?: Record<string, string>;
  refHref?: string;
  editable?: boolean;
  /** Hidden from the grid by default (still in the drawer). */
  hidden?: boolean;
  /** Shown in the create form. */
  inForm?: boolean;
  required?: boolean;
  width?: string;
};

export type ViewKind = "grid" | "kanban" | "calendar" | "gantt" | "gallery" | "form";

export type ViewConfig = {
  view?: ViewKind;
  groupBy?: string | null;
  sort?: { key: string; dir: "asc" | "desc" } | null;
  filters?: Record<string, string>;
  search?: string;
};

export type SavedViewSummary = { id: string; name: string; shared: boolean; config: ViewConfig; mine: boolean };

export type DataViewProps = {
  table: TableName;
  /** Saved views are kept per key, e.g. "projects" or "tasks:pr-kil-summer". */
  tableKey: string;
  rows: Record<string, unknown>[];
  fields: FieldDef[];
  titleField: string;
  views?: ViewKind[];
  defaultView?: ViewKind;
  kanbanField?: string;
  dateField?: string;
  startField?: string;
  endField?: string;
  /** Fields shown under the title on gallery cards. */
  galleryFields?: string[];
  canEdit?: boolean;
  canCreate?: boolean;
  createDefaults?: Record<string, unknown>;
  createLabel?: string;
  /** Row click navigates here ({id} is replaced) instead of opening the drawer. */
  href?: string;
  savedViews?: SavedViewSummary[];
  presets?: { name: string; config: ViewConfig }[];
  emptyText?: string;
  /** Comments in the drawer visible to clients too. */
  clientComments?: boolean;
  compact?: boolean;
};
