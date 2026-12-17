import type { TableName } from "@/lib/db/registry";
import type { OptionSet } from "@/lib/labels";
import type { NearestOrder } from "@/lib/order";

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
  | "url"
  /** A text field filled from place search; also sets the row's lat/lng. */
  | "place";

export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
  /** For select: an option set from lib/labels. */
  options?: OptionSet;
  /** For ref: id → label, and where a linked record lives. */
  refLabels?: Record<string, string>;
  refHref?: string;
  /** For ref: the table it links to, so a dropdown can add a new one by name. */
  refTable?: TableName;
  /** For ref: the linked record is a person, shown with an avatar. */
  person?: boolean;
  /** Set by the table: the person may add a new option / linked record here. */
  creatable?: boolean;
  editable?: boolean;
  /** Hidden from the grid by default (still in the drawer). */
  hidden?: boolean;
  /** Shown in the create form. */
  inForm?: boolean;
  required?: boolean;
  width?: string;
  /** For place: which fields hold the coordinates, and whether the text is the place's name (a town) or its full address. */
  place?: { lat: string; lng: string; text?: "name" | "address" };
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
  /** Timeline view: single dates are deadlines, shown as diamonds (deliverables). */
  ganttMilestones?: boolean;
  /** Timeline view: a field shown under each title, e.g. the project. */
  ganttSubField?: string;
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
  /** Group the table by this field until the person picks another (Monday-style groups). */
  defaultGroupBy?: string;
  /** Closest-date-first ordering (lib/order.ts) unless a column sort is picked. */
  order?: NearestOrder;
  /** The column that makes a row a subtask of another (tasks: parentId). */
  parentField?: string;
  /** A tick-box on each row that flips this field between two values. */
  completeToggle?: { key: string; done: string; open: string };
  canDelete?: boolean;
  /** Linked tables this person may add to from a dropdown (clients, locations…). */
  creatableTables?: TableName[];
  /** Words for one row in buttons, e.g. "task". */
  noun?: string;
};
