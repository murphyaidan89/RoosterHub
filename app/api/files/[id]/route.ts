import { NextResponse, type NextRequest } from "next/server";

import { getFileStorage } from "@/integrations/storage";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";

/**
 * Opens a file the hub keeps (call sheet PDFs, templates). The record is read
 * as the signed-in person, so the same permissions as everywhere else decide
 * who may open it (staff only today); the bytes come from private storage.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Sign in first.", { status: 401 });
  const { id } = await params;
  const viewer = { id: user.id, role: user.role };
  const store = getStore();
  const isTemplate = request.nextUrl.searchParams.get("type") === "template";
  const record = isTemplate
    ? await store.get(viewer, "callSheetTemplates", id).catch(() => null)
    : await store.get(viewer, "projectFiles", id).catch(() => null);
  if (!record) return new NextResponse("That file doesn't exist or you can't open it.", { status: 404 });
  const stored = await getFileStorage().get(record.filePath);
  if (!stored) return new NextResponse("The file is missing from storage. Make it again.", { status: 404 });
  const contentType = "contentType" in record ? record.contentType : stored.contentType;
  const inline = contentType === "application/pdf" && request.nextUrl.searchParams.get("download") !== "1";
  const asciiName = record.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new NextResponse(Buffer.from(stored.bytes), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(record.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
