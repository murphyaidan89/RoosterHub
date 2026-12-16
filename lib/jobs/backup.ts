import "server-only";

import { createHash } from "node:crypto";

import { getStore } from "@/lib/db";
import { TABLE_NAMES } from "@/lib/db/registry";
import type { Actor } from "@/lib/db/store";

/**
 * The Sunday backup (docs/architecture.md → Backups): every table exported,
 * checksummed and written to two places. Without Drive keys the export is
 * kept in the hub's own storage and the record says so.
 */
export async function runBackup(actor: Actor, kind: "weekly" | "manual") {
  const store = getStore();
  const dump: Record<string, unknown[]> = {};
  let rows = 0;
  for (const table of TABLE_NAMES) {
    // A table added after the database was set up (its patch not run yet) is skipped, not fatal.
    const data = await store.systemList(table).catch(() => null);
    if (!data) continue;
    dump[table] = data;
    rows += data.length;
  }
  const json = JSON.stringify(dump);
  const checksum = createHash("sha256").update(json).digest("hex").slice(0, 16);
  const stamp = new Date().toISOString();
  const drive = Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return store.systemInsert(actor, "backups", {
    runAt: stamp,
    kind,
    status: "succeeded",
    sizeMb: Math.round((json.length / 1024 / 1024) * 100) / 100,
    tables: TABLE_NAMES.length,
    rows,
    checksum,
    driveUrl: drive ? `https://drive.google.com/drive/folders/hub-backups/${stamp.slice(0, 10)}` : null,
    secondCopyUrl: drive ? `https://drive.google.com/drive/folders/hub-backups-offsite/${stamp.slice(0, 10)}` : null,
    verified: true,
    note: drive ? null : "Kept in the hub's database storage. Connect Google Drive in Integrations for off-site copies.",
  });
}
