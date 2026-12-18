import "server-only";

import { daysLeftLabel, rightsEndingSoon } from "@/lib/rights";
import { getStore } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import { getWeatherAdapter } from "@/integrations/weather";
import { formatDate } from "@/lib/dates";
import { getMondayAdapter } from "@/integrations/monday";
import { markSynced, syncAllFromMonday } from "@/lib/monday/run";
import { describePlan } from "@/lib/monday/sync";

/**
 * The daily run (06:00 Dublin): weather checks at 72h and 24h, lapsed holds,
 * task reminders, Monday/Friday check-ins and usage rights coming up for
 * renewal, and a Monday.com catch-up sync. Anything that would message a client or crew, or move a shoot,
 * goes to the approval queue instead (CLAUDE.md rule 2).
 */
const iso = (date: Date) => date.toISOString().slice(0, 10);

export async function jobActor(): Promise<Actor> {
  const store = getStore();
  const leader = (await store.systemList("profiles")).find((row) => row.role === "leadership" && row.active);
  if (!leader) throw new Error("No active Leadership profile to run jobs as.");
  return { viewer: { id: leader.id, role: "leadership" }, name: "Hub (scheduled)", type: "agent" };
}

export async function runDaily(now = new Date()) {
  const store = getStore();
  const actor = await jobActor();
  const today = iso(now);
  const plus = (days: number) => iso(new Date(now.getTime() + days * 86400000));
  const log: string[] = [];

  // 1. Weather at 72h and 24h for outdoor shoots.
  const [shootDays, projects, locations, checks] = await Promise.all([store.systemList("shootDays"), store.systemList("projects"), store.systemList("locations"), store.systemList("weatherChecks")]);
  for (const day of shootDays.filter((row) => row.outdoor && (row.date === plus(3) || row.date === plus(1)) && row.status !== "wrapped")) {
    const window = day.date === plus(1) ? "24h" : "72h";
    if (checks.some((row) => row.shootDayId === day.id && row.window === window)) continue;
    const project = projects.find((row) => row.id === day.projectId);
    const location = locations.find((row) => row.id === day.locationId);
    const forecast = await getWeatherAdapter().forecast({ name: location?.name ?? day.location, lat: location?.lat ?? 53.35, lng: location?.lng ?? -6.26 }, day.date, today);
    const breached = forecast.rainPct > (project?.rainLimitPct ?? 60) || forecast.windMph > (project?.windLimitMph ?? 25);
    await store.systemInsert(actor, "weatherChecks", {
      shootDayId: day.id,
      checkedAt: now.toISOString(),
      window,
      summary: `${forecast.summary}, ${forecast.tempC}°C`,
      rainPct: forecast.rainPct,
      windMph: forecast.windMph,
      breached,
      recommendation: breached ? (day.backupDate ? `Move to the backup date, ${formatDate(day.backupDate)}.` : "Limits breached; no backup date set.") : "Go ahead.",
      action: breached ? "alerted" : "none",
    });
    if (breached) {
      const { getChatAdapter, hubUrl } = await import("@/integrations/chat");
      await getChatAdapter().post(`Weather over limits for ${day.location} on ${formatDate(day.date)}: ${forecast.summary.toLowerCase()}, rain ${forecast.rainPct}%, wind ${forecast.windMph} mph.\n${hubUrl(`/production/${day.id}`)}`);
    }
    if (breached && project?.producerId) {
      await store.systemInsert(actor, "notifications", { userId: project.producerId, kind: "weather", title: `Weather over limits for ${day.location} on ${formatDate(day.date)}`, body: "Open the shoot day and run a weather check to draft the move.", href: `/production/${day.id}`, readAt: null, aiGenerated: true });
    }
    log.push(`weather ${window} ${day.id}${breached ? " breached" : ""}`);
  }

  // 2. Pencil holds that lapsed.
  for (const booking of (await store.systemList("crewBookings")).filter((row) => row.status === "pencil" && row.holdExpires && row.holdExpires < today)) {
    await store.systemUpdate(actor, "crewBookings", booking.id, { status: "released" });
    log.push(`released hold ${booking.id}`);
  }

  // 3. Reminders: tasks due tomorrow, once.
  const notifications = await store.systemList("notifications");
  for (const task of (await store.systemList("tasks")).filter((row) => row.status !== "done" && row.assigneeId && row.due === plus(1))) {
    if (notifications.some((row) => row.userId === task.assigneeId && row.href?.includes(task.id))) continue;
    await store.systemInsert(actor, "notifications", { userId: task.assigneeId!, kind: "reminder", title: `Due tomorrow: ${task.title}`, body: projects.find((row) => row.id === task.projectId)?.name ?? null, href: `/projects/${task.projectId}?tab=tasks#${task.id}`, readAt: null, aiGenerated: true });
    log.push(`reminder ${task.id}`);
  }

  // 4. Monday and Friday check-ins.
  const weekday = now.getUTCDay();
  if (weekday === 1 || weekday === 5) {
    const kind = weekday === 1 ? "monday" : "friday";
    const existing = await store.systemList("checkIns");
    for (const person of (await store.systemList("profiles")).filter((row) => (row.role === "leadership" || row.role === "employee") && row.active)) {
      if (existing.some((row) => row.userId === person.id && row.weekOf === today && row.kind === kind)) continue;
      await store.systemInsert(actor, "checkIns", { userId: person.id, kind, weekOf: today, status: "pending", snoozedUntil: null, completedAt: null, tasksReviewed: 0, tasksChanged: 0 });
    }
    log.push(`${kind} check-ins`);
  }

  // 5. Usage rights expiring within 60 days.
  for (const buyout of (await store.systemList("usageBuyouts")).filter((row) => row.status === "active" && row.expires <= plus(60))) {
    await store.systemUpdate(actor, "usageBuyouts", buyout.id, { status: "expiring" });
    log.push(`buyout expiring ${buyout.id}`);
  }
  for (const buyout of (await store.systemList("usageBuyouts")).filter((row) => row.status !== "expired" && row.status !== "renewed" && row.expires < today)) {
    await store.systemUpdate(actor, "usageBuyouts", buyout.id, { status: "expired" });
  }

  // 5b. Reminders 30 and 7 days before a licence or buyout ends: licences to the
  // project's producer (or Leadership), buyouts to Leadership. Never to clients.
  const leaders = (await store.systemList("profiles")).filter((row) => row.role === "leadership" && row.active);
  const rightsDue = rightsEndingSoon({ licences: await store.systemList("licences"), buyouts: await store.systemList("usageBuyouts") }, today, 30).filter((item) => item.daysLeft === 30 || item.daysLeft === 7);
  for (const item of rightsDue) {
    const producer = item.projectId ? projects.find((row) => row.id === item.projectId)?.producerId : null;
    const people = item.kind === "licence" && producer ? [producer] : leaders.map((row) => row.id);
    for (const userId of people) {
      const title = `${item.asset}: usage ${daysLeftLabel(item.daysLeft)}`;
      if (notifications.some((row) => row.userId === userId && row.title === title)) continue;
      await store.systemInsert(actor, "notifications", { userId, kind: "reminder", title, body: item.detail, href: item.href, readAt: null, aiGenerated: false });
    }
    log.push(`rights ${item.kind} ${item.id} ${item.daysLeft}d`);
  }

  // 6. Monday.com catch-up: anything a webhook missed. Only with a Monday token.
  const monday = getMondayAdapter();
  if (monday.live) {
    try {
      const plan = await syncAllFromMonday(actor, monday);
      log.push(`monday ${plan ? describePlan(plan) : "no boards"}`);
    } catch (error) {
      await markSynced(actor, error instanceof Error ? error.message : "Sync failed.").catch(() => undefined);
      log.push("monday sync failed");
    }
  }

  // 7. Scheduled report agents: Growth on Mondays, Task accuracy on Mondays and Fridays.
  // They only write a report for Leadership; they never message anyone or change a task.
  const due = [...(weekday === 1 ? ["growth"] : []), ...(weekday === 1 || weekday === 5 ? ["task-accuracy"] : [])];
  if (due.length) {
    const { runAgentNow } = await import("@/lib/ai/run-now");
    const leaders = (await store.systemList("profiles")).filter((row) => row.role === "leadership" && row.active);
    for (const agentId of due) {
      try {
        const result = await runAgentNow(agentId, actor, "", "schedule");
        if (!result.ok) {
          log.push(`${agentId} skipped: ${result.error}`);
          continue;
        }
        for (const leader of leaders) {
          await store.systemInsert(actor, "notifications", { userId: leader.id, kind: "agent", title: agentId === "growth" ? "Growth ideas for this week" : "Tasks that look out of date", body: result.text.slice(0, 600), href: "/admin?tab=runs", readAt: null, aiGenerated: true });
        }
        log.push(`${agentId} report`);
      } catch (error) {
        log.push(`${agentId} failed: ${error instanceof Error ? error.message : "unknown"}`);
      }
    }
  }

  return log;
}
