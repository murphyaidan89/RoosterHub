import type { Metadata } from "next";

import { ClientDashboard } from "@/components/dashboard/client-dashboard";
import { DashboardHeader, SampleDataNote } from "@/components/dashboard/parts";
import { requireRole } from "@/lib/auth/session";
import { getClientDashboard } from "@/lib/dashboards/client";
import { getDataSource } from "@/lib/data";

export const metadata: Metadata = { title: "My projects" };

/** Client portal home: their projects, reviews and invoices. */
export default async function Page() {
  const user = await requireRole("client");
  const data = await getClientDashboard(getDataSource(), { id: user.id, role: user.role });
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
      <DashboardHeader firstName={user.fullName.split(" ")[0]} subtitle={user.company} />
      <h1 className="mb-4 text-lg font-semibold tracking-tight">My projects</h1>
      <ClientDashboard data={data} />
      <SampleDataNote />
    </div>
  );
}
