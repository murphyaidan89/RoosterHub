import { after, NextResponse, type NextRequest } from "next/server";

import { jobActor } from "@/lib/jobs/daily";
import { markSynced, syncItemsFromMonday } from "@/lib/monday/run";
import { isValidWebhookKey } from "@/lib/monday/webhook";

/**
 * Monday.com calls this when an item on a project or task board is added,
 * renamed or changed (Settings → Integrations → "Turn on automatic updates").
 * Monday first sends a one-off challenge, which is echoed back. After that,
 * each event syncs just that item, once the answer has gone back to Monday.
 * Deletions are ignored: nothing in the hub is deleted from Monday.
 */
type MondayEvent = { type?: string; pulseId?: number | string; itemId?: number | string; boardId?: number | string };

export async function POST(request: NextRequest) {
  if (!isValidWebhookKey(request.nextUrl.searchParams.get("key"))) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  let body: { challenge?: string; event?: MondayEvent };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (body.challenge) return NextResponse.json({ challenge: body.challenge });

  const event = body.event ?? {};
  const itemId = String(event.pulseId ?? event.itemId ?? "");
  if (!/^\d+$/.test(itemId) || /delete|archive/i.test(event.type ?? "")) return NextResponse.json({ ok: true, ignored: true });

  after(async () => {
    const actor = await jobActor();
    try {
      await syncItemsFromMonday(actor, [itemId]);
    } catch (error) {
      await markSynced(actor, error instanceof Error ? error.message : "Sync failed.").catch(() => undefined);
    }
  });
  return NextResponse.json({ ok: true });
}
