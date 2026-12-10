import "server-only";

import { getStore } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import { formatDate } from "@/lib/dates";
import type { GoogleDay } from "@/integrations/google/day";
import { googleDigestLines } from "@/integrations/google/digest-lines";

/** The morning digest's facts for one person, as short bullets. */
export async function buildDigest(actor: Actor, google?: GoogleDay | null): Promise<string> {
  const store = getStore();
  const viewer = actor.viewer;
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const in3 = new Date(now.getTime() + 3 * 86400000).toISOString().slice(0, 10);
  const [tasks, shootDays, approvals, projects, deliverables] = await Promise.all([
    store.list(viewer, "tasks"),
    store.list(viewer, "shootDays"),
    store.list(viewer, "approvals"),
    store.list(viewer, "projects"),
    store.list(viewer, "deliverables"),
  ]);
  const mine = tasks.filter((task) => task.assigneeId === viewer.id && task.status !== "done");
  const dueToday = mine.filter((task) => task.due === today);
  const late = mine.filter((task) => task.due && task.due < today);
  const shoots = shootDays.filter((day) => day.date >= today && day.date <= in3);
  const waiting = approvals.filter((row) => row.status === "pending" && (row.assigneeId === viewer.id || viewer.role === "leadership"));
  const name = (id: string) => projects.find((row) => row.id === id)?.name.split(" · ")[0] ?? "";
  const reviewSoon = deliverables.filter((row) => row.status === "client_review");
  const bullets = [
    dueToday.length ? `Due today: ${dueToday.map((t) => t.title).join("; ")}.` : "Nothing of yours is due today.",
    late.length ? `${late.length} late: ${late.slice(0, 3).map((t) => t.title).join("; ")}${late.length > 3 ? "…" : ""}.` : "Nothing late.",
    shoots.length ? `Shoots in the next 72 hours: ${shoots.map((d) => `${name(d.projectId)} ${formatDate(d.date)}${d.weatherRisk === "poor" ? " (weather poor)" : ""}`).join("; ")}.` : "No shoots in the next 72 hours.",
    waiting.length ? `${waiting.length} approval${waiting.length === 1 ? "" : "s"} waiting on you.` : "Nothing waiting for your approval.",
    reviewSoon.length ? `Get ahead: ${reviewSoon.length} cut${reviewSoon.length === 1 ? " is" : "s are"} with clients for review.` : "",
    ...googleDigestLines(google, now),
  ].filter(Boolean);
  return bullets.map((line) => `- ${line}`).join("\n");
}
