/**
 * Loads the starting records into Supabase.
 *   npx tsx scripts/seed-records.ts         → calls public.hub_reseed with the service key
 *   npx tsx scripts/seed-records.ts --sql   → prints SQL instead (db/tests on plain Postgres)
 */
import { createClient } from "@supabase/supabase-js";

import { seedPayload } from "../lib/db/seed-payload";

async function main() {
  const payload = seedPayload();
  if (process.argv.includes("--sql")) {
    const tag = "$seed$";
    const json = JSON.stringify(payload).split(tag).join("");
    process.stdout.write(`select public.hub_reseed(${tag}${json}${tag}::jsonb);\n`);
    return;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY (npx supabase status --workdir db shows the local one).");
  const { error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("hub_reseed", { payload });
  if (error) throw new Error(error.message);
  console.log("Starting records loaded.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
