import type { ActorType } from "./types";
import type { Row, TableName } from "./registry";
import type { Viewer } from "./policies";

/** Who is making a change: a person, or an agent working for a person. */
export type Actor = {
  viewer: Viewer;
  name: string;
  type: ActorType;
};

/** Values for a new row: the store fills id and the audit columns. */
/** Fields that may be left out of a new row: the project code is given by the database. */
type OptionalOnInsert = "code" | "driveUrl";

export type NewRow<N extends TableName> = Omit<Row<N>, "id" | "createdAt" | "updatedAt" | "createdBy" | "updatedBy" | "actorType" | OptionalOnInsert> &
  Partial<Pick<Row<N>, OptionalOnInsert & keyof Row<N>>> & {
    id?: string;
  };

export type Patch<N extends TableName> = Partial<Omit<Row<N>, "id" | "createdAt" | "createdBy">>;

export class PermissionError extends Error {
  constructor(message = "You don't have access to do that.") {
    super(message);
    this.name = "PermissionError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "That record doesn't exist or you can't see it.") {
    super(message);
    this.name = "NotFoundError";
  }
}

/**
 * The one door to the hub's data. Every read and write is made as a viewer
 * and scoped by row-level security (Supabase) or the matching policies
 * (lib/db/policies.ts) in the in-memory store. Every write lands in the
 * activity log with who made it and whether a person or an agent did.
 */
export interface HubStore {
  readonly kind: "memory" | "supabase";
  list<N extends TableName>(viewer: Viewer, table: N): Promise<Row<N>[]>;
  get<N extends TableName>(viewer: Viewer, table: N, id: string): Promise<Row<N> | null>;
  insert<N extends TableName>(actor: Actor, table: N, values: NewRow<N>): Promise<Row<N>>;
  /** Several rows of one table in one go (one round trip on Supabase), same rules as insert. */
  insertMany<N extends TableName>(actor: Actor, table: N, values: NewRow<N>[]): Promise<Row<N>[]>;
  update<N extends TableName>(actor: Actor, table: N, id: string, patch: Patch<N>): Promise<Row<N>>;
  remove<N extends TableName>(actor: Actor, table: N, id: string): Promise<void>;
  /** Restores the starting records (Settings → Workspace). Leadership only. */
  reset(actor: Actor): Promise<void>;
  /**
   * Writes made by the hub itself (agent runs, approvals, notifications,
   * scheduled jobs), not by a person through a page. Still logged with the
   * actor. Never call with values that came straight from the browser.
   */
  systemInsert<N extends TableName>(actor: Actor, table: N, values: NewRow<N>): Promise<Row<N>>;
  systemUpdate<N extends TableName>(actor: Actor, table: N, id: string, patch: Patch<N>): Promise<Row<N>>;
  /** Unscoped reads for scheduled jobs and backups. Never call from a page. */
  systemList<N extends TableName>(table: N): Promise<Row<N>[]>;
}
