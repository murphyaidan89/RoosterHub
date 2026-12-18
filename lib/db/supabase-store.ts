import "server-only";

import { createClient } from "@supabase/supabase-js";

import { env } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildPolicyContext } from "./context";
import { fromDb, isMissingColumn, toDb, withoutLateColumns } from "./mapping";
import { redact, type Viewer } from "./policies";
import { sqlTableName, type Row, type TableName } from "./registry";
import { seedPayload } from "./seed-payload";
import { NotFoundError, PermissionError, type HubStore } from "./store";

/**
 * The hub's data in Supabase. Every query runs with the signed-in user's
 * session, so Postgres row-level security decides what comes back. The
 * activity log is written by database triggers (see the migration), so a
 * change can't skip it.
 */
export function createSupabaseStore(): HubStore {
  const client = () => createSupabaseServerClient();

  /** Portal users: drop internal fields the policies say they never receive. */
  async function redactFor<N extends TableName>(viewer: Viewer, table: N, rows: Row<N>[]): Promise<Row<N>[]> {
    if (viewer.role === "leadership" || viewer.role === "employee") return rows;
    if (table !== "projects" && table !== "shootDays" && table !== "crew") return rows;
    const supabase = await client();
    const read = async <M extends TableName>(name: M) =>
      ((await supabase.from(sqlTableName(name)).select("*")).data ?? []).map((row) => fromDb<Row<M>>(name, row));
    const ctx = buildPolicyContext(viewer, {
      profiles: await read("profiles"),
      projects: await read("projects"),
      crew: await read("crew"),
      crewBookings: await read("crewBookings"),
      shootDays: await read("shootDays"),
      deliverables: await read("deliverables"),
    });
    return rows.map((row) => redact(table, row, ctx));
  }

  return {
    kind: "supabase",

    async list(viewer, table) {
      const supabase = await client();
      const { data, error } = await supabase.from(sqlTableName(table)).select("*").order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return redactFor(viewer, table, (data ?? []).map((row) => fromDb<Row<typeof table>>(table, row)));
    },

    async get(viewer, table, id) {
      const supabase = await client();
      const { data, error } = await supabase.from(sqlTableName(table)).select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const [row] = await redactFor(viewer, table, [fromDb<Row<typeof table>>(table, data)]);
      return row;
    },

    async insert(actor, table, values) {
      const supabase = await client();
      const payload = toDb(table, { ...(values as object), actorType: actor.type });
      const write = (body: Record<string, unknown>) => supabase.from(sqlTableName(table)).insert(body).select("*").single();
      let { data, error } = await write(payload);
      if (isMissingColumn(error)) ({ data, error } = await write(withoutLateColumns(table, payload)));
      if (error) throw error.code === "42501" ? new PermissionError() : new Error(error.message);
      return fromDb(table, data);
    },

    async insertMany(actor, table, values) {
      if (!values.length) return [];
      const supabase = await client();
      const payload = values.map((row) => toDb(table, { ...(row as object), actorType: actor.type }));
      const write = (body: Record<string, unknown>[]) => supabase.from(sqlTableName(table)).insert(body).select("*");
      let { data, error } = await write(payload);
      if (isMissingColumn(error)) ({ data, error } = await write(payload.map((row) => withoutLateColumns(table, row))));
      if (error) throw error.code === "42501" ? new PermissionError() : new Error(error.message);
      return (data ?? []).map((row) => fromDb(table, row));
    },

    async update(actor, table, id, patch) {
      const supabase = await client();
      const payload = toDb(table, { ...(patch as object), actorType: actor.type }, "update");
      const write = (body: Record<string, unknown>) => supabase.from(sqlTableName(table)).update(body).eq("id", id).select("*").maybeSingle();
      let { data, error } = await write(payload);
      if (isMissingColumn(error)) ({ data, error } = await write(withoutLateColumns(table, payload)));
      if (error) throw error.code === "42501" ? new PermissionError() : new Error(error.message);
      if (!data) throw new NotFoundError();
      return fromDb(table, data);
    },

    async remove(_actor, table, id) {
      const supabase = await client();
      const { error, count } = await supabase.from(sqlTableName(table)).delete({ count: "exact" }).eq("id", id);
      if (error) throw new Error(error.message);
      if (!count) throw new NotFoundError();
    },

    async reset(actor) {
      if (actor.viewer.role !== "leadership") throw new PermissionError();
      await reseedSupabase();
    },

    async systemInsert(actor, table, values) {
      const payload = toDb(table, { ...(values as object), actorType: actor.type, createdBy: actor.viewer.id, updatedBy: actor.viewer.id });
      const write = (body: Record<string, unknown>) => serviceClient().from(sqlTableName(table)).insert(body).select("*").single();
      let { data, error } = await write(payload);
      if (isMissingColumn(error)) ({ data, error } = await write(withoutLateColumns(table, payload)));
      if (error) throw new Error(error.message);
      return fromDb(table, data);
    },

    async systemUpdate(actor, table, id, patch) {
      const payload = toDb(table, { ...(patch as object), actorType: actor.type, updatedBy: actor.viewer.id }, "update");
      const write = (body: Record<string, unknown>) => serviceClient().from(sqlTableName(table)).update(body).eq("id", id).select("*").maybeSingle();
      let { data, error } = await write(payload);
      if (isMissingColumn(error)) ({ data, error } = await write(withoutLateColumns(table, payload)));
      if (error) throw new Error(error.message);
      if (!data) throw new NotFoundError();
      return fromDb(table, data);
    },

    async systemList(table) {
      const admin = serviceClient();
      const { data, error } = await admin.from(sqlTableName(table)).select("*");
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => fromDb<Row<typeof table>>(table, row));
    },
  };
}

function serviceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.supabaseUrl || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is needed for scheduled jobs and restoring records.");
  return createClient(env.supabaseUrl, key, { auth: { persistSession: false } });
}

/**
 * Replaces every table except people with the starting records, in one
 * transaction (public.hub_reseed). People keep their sign-ins.
 */
export async function reseedSupabase(now = new Date()) {
  const { error } = await serviceClient().rpc("hub_reseed", { payload: seedPayload(now) });
  if (error) throw new Error(`Restoring the starting records failed: ${error.message}`);
}
