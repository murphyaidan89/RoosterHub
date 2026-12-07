import { NextResponse, type NextRequest } from "next/server";

import { runBackup } from "@/lib/jobs/backup";
import { jobActor, runDaily } from "@/lib/jobs/daily";

/**
 * Vercel Cron calls these (see vercel.json) with the CRON_SECRET as a bearer
 * token. Nothing else can trigger them.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ job: string }> }) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const { job } = await params;
  if (job === "daily") return NextResponse.json({ ok: true, log: await runDaily() });
  if (job === "backup") {
    const backup = await runBackup(await jobActor(), "weekly");
    return NextResponse.json({ ok: true, rows: backup.rows, checksum: backup.checksum });
  }
  return NextResponse.json({ error: "Unknown job" }, { status: 404 });
}
