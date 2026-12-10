"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { buildMondayDemo, getMondayAdapter } from "@/integrations/monday";
import { currentActor } from "@/lib/auth/actor";
import { PermissionError } from "@/lib/db";
import { buildSeed } from "@/lib/db/seed";
import { markSynced, syncAllFromMonday } from "@/lib/monday/run";
import { describePlan } from "@/lib/monday/sync";
import { turnOnAutoSync } from "@/lib/monday/webhook";

type Result = { ok: true; message: string } | { ok: false; error: string };
const fail = (error: unknown): Result => ({ ok: false, error: error instanceof Error ? error.message : "Something went wrong." });

async function leader() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership") throw new PermissionError("Monday.com settings are for Leadership & Ops.");
  return actor;
}

/**
 * Pulls every project and task board from Monday and links, updates or adds
 * them in the hub (lib/monday/sync.ts). Leadership only; each change is in
 * the activity log as "<name> via Monday.com".
 */
export async function syncFromMonday(): Promise<Result> {
  let actor: Awaited<ReturnType<typeof leader>> | null = null;
  try {
    actor = await leader();
    const monday = getMondayAdapter();
    const plan = await syncAllFromMonday(actor, monday);
    if (!plan) return { ok: true, message: "No project or task boards found in Monday. Board names need the word \"Projects\" or \"Tasks\"." };
    revalidatePath("/", "layout");
    return { ok: true, message: `${monday.live ? "Synced from Monday.com" : "Synced from the built-in Monday boards"}: ${describePlan(plan)}` };
  } catch (error) {
    if (actor) await markSynced(actor, error instanceof Error ? error.message : "Sync failed.").catch(() => undefined);
    return fail(error);
  }
}

/**
 * Creates the Rooster boards in the connected Monday account, built from the
 * hub's starting records. Boards that already exist are left alone, so a
 * second press does nothing.
 */
export async function fillMondayWithDemo(): Promise<Result> {
  try {
    await leader();
    const monday = getMondayAdapter();
    if (!monday.live) return { ok: false, error: "Add MONDAY_API_TOKEN in Vercel first. Until then the hub uses its built-in Monday boards." };
    const result = await monday.createBoards(buildMondayDemo(buildSeed()));
    revalidatePath("/admin", "layout");
    const made = result.created.map((board) => `${board.name} (${board.items} items)`).join(" and ");
    if (!made) return { ok: true, message: `Nothing to add: ${result.skipped.join(" and ")} ${result.skipped.length === 1 ? "is" : "are"} already in Monday.` };
    return { ok: true, message: `Added ${made} to Monday.${result.skipped.length ? ` Left ${result.skipped.join(" and ")} as it was.` : ""} Now press "Sync from Monday".` };
  } catch (error) {
    return fail(error);
  }
}

/**
 * Asks Monday to tell the hub about every change on the project and task
 * boards (webhooks to /api/integrations/monday/webhook). Monday checks the
 * address straight away, so this has to be pressed on the live site, which
 * Monday can reach; previews sit behind the Vercel sign-in.
 */
export async function enableMondayAutoSync(): Promise<Result> {
  try {
    await leader();
    const monday = getMondayAdapter();
    if (!monday.live) return { ok: false, error: "Add MONDAY_API_TOKEN in Vercel first." };
    const list = await headers();
    const host = list.get("x-forwarded-host") ?? list.get("host");
    if (!host || host.startsWith("localhost") || host.startsWith("127.")) return { ok: false, error: "Turn this on from the live hub, not a copy on this computer: Monday needs an address it can reach." };
    const proto = list.get("x-forwarded-proto") ?? "https";
    const result = await turnOnAutoSync(`${proto}://${host}`, monday);
    revalidatePath("/admin", "layout");
    if (result.length === 0) return { ok: false, error: "No project or task boards in Monday yet. Add the Rooster boards first." };
    const added = result.reduce((sum, row) => sum + row.added, 0);
    return { ok: true, message: added ? `Automatic updates are on for ${result.map((row) => row.board).join(" and ")}. Changes in Monday now reach the hub within seconds.` : "Automatic updates were already on." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/challenge|url|verify|reach/i.test(message)) return { ok: false, error: "Monday couldn't reach the hub at this address. Press this on the live site (rooster-hub.vercel.app), not a preview, which sits behind the Vercel sign-in." };
    return fail(error);
  }
}
