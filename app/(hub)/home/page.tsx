import type { Metadata } from "next";

import { EmployeeDashboard } from "@/components/dashboard/employee-dashboard";
import { LeadershipDashboard } from "@/components/dashboard/leadership-dashboard";
import { DashboardHeader, SampleDataNote } from "@/components/dashboard/parts";
import { requireStaff } from "@/lib/auth/session";
import { getEmployeeDashboard } from "@/lib/dashboards/employee";
import { getLeadershipDashboard } from "@/lib/dashboards/leadership";
import { getDataSource } from "@/lib/data";

export const metadata: Metadata = { title: "Home" };

/** Staff home: the Leadership dashboard or the Employee dashboard, by role. */
export default async function HomePage() {
  const user = await requireStaff();
  const viewer = { id: user.id, role: user.role };
  const source = getDataSource();
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="sr-only">Home</h1>
      {user.role === "leadership" ? (
        <>
          <DashboardHeader firstName={firstName} subtitle="The studio at a glance: work, money, clients and the team." />
          <LeadershipDashboard data={await getLeadershipDashboard(source, viewer)} />
        </>
      ) : (
        <>
          <DashboardHeader firstName={firstName} subtitle="Your work and the studio's projects." />
          <EmployeeDashboard data={await getEmployeeDashboard(source, viewer)} />
        </>
      )}
      <SampleDataNote />
    </div>
  );
}
