import type { Metadata } from "next";
import Link from "next/link";

import { ApprovalCard } from "@/components/approvals/approval-card";
import { EmployeeDashboard } from "@/components/dashboard/employee-dashboard";
import { LeadershipDashboard } from "@/components/dashboard/leadership-dashboard";
import { DashboardHeader } from "@/components/dashboard/parts";
import { GoogleSummary } from "@/components/home/google-summary";
import { RightsPanel } from "@/components/home/rights-panel";
import { CheckInCard, DigestCard, QuickActions } from "@/components/home/today";
import { loadGoogleDay } from "@/integrations/google/day";
import { buildDigest } from "@/lib/ai/digest";
import { approvalCards } from "@/lib/approvals/cards";
import { getEmployeeDashboard } from "@/lib/dashboards/employee";
import { getLeadershipDashboard } from "@/lib/dashboards/leadership";
import { getDataSource } from "@/lib/data";
import { isoInDays } from "@/lib/dates";
import { staffHub } from "@/lib/hub";
import { rightsEndingSoon } from "@/lib/rights";

export const metadata: Metadata = { title: "Home" };

/** Staff home: today's digest, check-in and approvals, then the role dashboard. */
export default async function HomePage({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  const hub = await staffHub();
  const { google: notice } = await searchParams;
  const { user, viewer } = hub;
  const source = getDataSource();
  const firstName = user.fullName.split(" ")[0];
  const googleDay = await loadGoogleDay(user);
  const [digest, cards, checkIns, tasks, projects] = await Promise.all([
    buildDigest(hub.actor, googleDay),
    approvalCards(hub, (row) => row.status === "pending"),
    hub.load("checkIns"),
    hub.load("tasks"),
    hub.load("projects"),
  ]);
  const waiting = cards.filter((card) => card.canDecide);
  const now = new Date().toISOString();
  const checkIn = checkIns.find((row) => row.userId === user.id && (row.status === "pending" || (row.status === "snoozed" && (row.snoozedUntil ?? "") < now)));
  const myTasks = tasks.filter((row) => row.assigneeId === user.id && row.status !== "done").slice(0, 8);
  const projectName = (id: string) => projects.find((row) => row.id === id)?.name ?? "";
  // Usage rights: licences for the whole team; buyouts (with their renewal fees) for Leadership.
  const rights = rightsEndingSoon(
    {
      licences: await hub.load("licences").catch(() => []),
      buyouts: hub.isLeadership ? await hub.load("usageBuyouts").catch(() => []) : [],
    },
    isoInDays(0),
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="sr-only">Home</h1>
      <DashboardHeader
        firstName={firstName}
        subtitle={user.role === "leadership" ? "The studio at a glance: work, money, clients and the team." : "Your work and the studio's projects."}
      />
      <div className="mb-6 flex flex-col gap-4">
        <QuickActions />
        <div className="grid gap-4 lg:grid-cols-2">
          <DigestCard text={digest} />
          {checkIn && myTasks.length > 0 ? (
            <CheckInCard checkInId={checkIn.id} kind={checkIn.kind} tasks={myTasks.map((task) => ({ id: task.id, title: task.title, projectName: projectName(task.projectId), status: task.status, due: task.due }))} />
          ) : waiting.length > 0 ? (
            <div className="flex flex-col gap-3" data-testid="waiting-on-me">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Waiting on you</h2>
                <Link href="/approvals" className="text-xs text-muted-foreground hover:text-foreground">
                  All {waiting.length} approvals
                </Link>
              </div>
              {waiting.slice(0, 2).map((card) => (
                <ApprovalCard key={card.id} approval={card} compact />
              ))}
            </div>
          ) : null}
        </div>
        <RightsPanel items={rights} projectName={Object.fromEntries(projects.map((row) => [row.id, row.name]))} />
        <GoogleSummary day={googleDay} notice={typeof notice === "string" ? notice : undefined} manageInSettings={hub.isLeadership} />
        {checkIn && waiting.length > 0 && (
          <div className="flex flex-col gap-3" data-testid="waiting-on-me">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Waiting on you</h2>
              <Link href="/approvals" className="text-xs text-muted-foreground hover:text-foreground">
                All {waiting.length} approvals
              </Link>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {waiting.slice(0, 2).map((card) => (
                <ApprovalCard key={card.id} approval={card} compact />
              ))}
            </div>
          </div>
        )}
      </div>
      {user.role === "leadership" ? (
        <LeadershipDashboard data={await getLeadershipDashboard(source, viewer)} />
      ) : (
        <EmployeeDashboard data={await getEmployeeDashboard(source, viewer)} />
      )}
    </div>
  );
}
