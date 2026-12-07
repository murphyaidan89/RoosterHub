import type { Metadata } from "next";

import { FreelancerDashboard } from "@/components/dashboard/freelancer-dashboard";
import { DashboardHeader, SampleDataNote } from "@/components/dashboard/parts";
import { requireRole } from "@/lib/auth/session";
import { getFreelancerDashboard } from "@/lib/dashboards/freelancer";
import { getDataSource } from "@/lib/data";

export const metadata: Metadata = { title: "My jobs" };

/** Crew portal home: bookings, call sheets and invoices. */
export default async function Page() {
  const user = await requireRole("freelance");
  const data = await getFreelancerDashboard(getDataSource(), { id: user.id, role: user.role });
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
      <DashboardHeader firstName={user.fullName.split(" ")[0]} subtitle={user.title} />
      <h1 className="mb-4 text-lg font-semibold tracking-tight">My jobs</h1>
      <FreelancerDashboard data={data} />
      <SampleDataNote />
    </div>
  );
}
