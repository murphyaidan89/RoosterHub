import { NextResponse, type NextRequest } from "next/server";

import { getSessionUser } from "@/lib/auth/session";
import { isStaff } from "@/lib/auth/roles";
import { getStore } from "@/lib/db";
import { DOCX_TYPE } from "@/lib/production/call-sheet-template";
import { fillRelease, isReleaseKind, releaseFileName, releaseTemplate, type ReleaseDetails } from "@/lib/production/release-forms";

/**
 * Downloads a talent or location release as Word. With ?shootDay= or
 * ?project= it's filled in with that shoot's project, client, date and
 * location, read as the signed-in person so the usual permissions apply;
 * without, it's the blank form for Knowledge & templates. Staff only.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Sign in first.", { status: 401 });
  if (!isStaff(user.role)) return new NextResponse("Release forms are for the team.", { status: 403 });
  const { kind } = await params;
  if (!isReleaseKind(kind)) return new NextResponse("There's no release form of that kind.", { status: 404 });

  const viewer = { id: user.id, role: user.role };
  const store = getStore();
  const shootDayId = request.nextUrl.searchParams.get("shootDay");
  const projectId = request.nextUrl.searchParams.get("project");
  let details: ReleaseDetails | null = null;

  if (shootDayId || projectId) {
    const day = shootDayId ? await store.get(viewer, "shootDays", shootDayId).catch(() => null) : null;
    const project = await store.get(viewer, "projects", day?.projectId ?? projectId ?? "").catch(() => null);
    if (!project) return new NextResponse("That project doesn't exist or you can't open it.", { status: 404 });
    const client = await store.get(viewer, "clients", project.clientId).catch(() => null);
    const days = day ? [day] : (await store.list(viewer, "shootDays")).filter((row) => row.projectId === project.id);
    // One shoot day: its location. A whole project: the project's own location.
    const locationId = day ? day.locationId : project.locationId;
    const place = locationId ? await store.get(viewer, "locations", locationId).catch(() => null) : null;
    const dayNames = [...new Set(days.map((row) => row.location).filter(Boolean))];
    details = {
      project: project.name,
      client: client?.name,
      dates: days.map((row) => row.date),
      location: place?.name ?? (day ? day.location : dayNames.length === 1 ? dayNames[0] : null),
      address: place?.address,
    };
  }

  const bytes = fillRelease(await releaseTemplate(kind), details);
  const fileName = releaseFileName(kind, details?.project);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": DOCX_TYPE,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
