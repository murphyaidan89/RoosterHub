import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session";
import { budgetCsv, budgetFileName, budgetPdf, buildBudgetExport } from "@/lib/budget/export";
import { formatDate } from "@/lib/dates";
import { getStore } from "@/lib/db";

/**
 * Downloads a project's budget sheet as CSV or a Maverick-styled PDF, made
 * fresh from the hub's figures. Leadership & Ops only; reads run as the
 * signed-in person, so row-level security applies too.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; format: string }> }) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Sign in first.", { status: 401 });
  if (user.role !== "leadership") return new NextResponse("Only Leadership & Ops can download budgets.", { status: 403 });
  const { id, format } = await params;
  if (format !== "csv" && format !== "pdf") return new NextResponse("Choose csv or pdf.", { status: 404 });

  const viewer = { id: user.id, role: user.role };
  const store = getStore();
  const project = await store.get(viewer, "projects", id);
  if (!project) return new NextResponse("That project doesn't exist or you can't open it.", { status: 404 });
  const [lines, financials, client, producer] = await Promise.all([
    store.list(viewer, "budgetLines"),
    store.list(viewer, "projectFinancials"),
    store.get(viewer, "clients", project.clientId),
    project.producerId ? store.get(viewer, "profiles", project.producerId) : Promise.resolve(null),
  ]);
  const mine = lines.filter((row) => row.projectId === id);
  if (!mine.length) return new NextResponse("This project has no budget lines yet. Add them on its Budget tab first.", { status: 404 });
  const fin = financials.find((row) => row.projectId === id);
  const model = buildBudgetExport({
    projectName: project.name,
    clientName: client?.name ?? "",
    producer: producer?.fullName ?? "unassigned",
    dates: `${formatDate(project.startDate)} to ${formatDate(project.endDate)}`,
    lines: mine,
    fin,
    currency: fin?.budget.currency ?? mine[0].estimate.currency,
  });

  const fileName = budgetFileName(model, format);
  const body = format === "csv" ? Buffer.from(budgetCsv(model), "utf8") : Buffer.from(await budgetPdf(model));
  const asciiName = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new NextResponse(body, {
    headers: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/pdf",
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
