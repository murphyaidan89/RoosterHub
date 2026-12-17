import "server-only";

import { getStore } from "@/lib/db";
import type { Actor } from "@/lib/db/store";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { optionLabel } from "@/lib/labels";

/**
 * Ask the Hub, mock side: finds the records the person can see that match
 * the question and writes a short answer from them. In live mode the same
 * records go to the model as context. Every read runs as the person, so the
 * answer can't include anything their role can't see.
 */
type Source = { label: string; href: string };

const today = () => new Date().toISOString().slice(0, 10);
const words = (text: string) => text.toLowerCase().split(/[^a-z0-9áéíóú']+/).filter((word) => word.length > 2);
const STOP = new Set(["what", "when", "where", "who", "the", "and", "are", "for", "this", "that", "with", "have", "has", "our", "any", "how", "much", "many", "next", "week", "show", "list", "tell", "about", "there", "does", "due"]);

export async function answerQuestion(actor: Actor, question: string): Promise<{ text: string; sources: Source[]; context: string; snapshot: string }> {
  const store = getStore();
  const viewer = actor.viewer;
  const [projects, tasks, shootDays, deliverables, invoices, crew, clients] = await Promise.all([
    store.list(viewer, "projects"),
    store.list(viewer, "tasks"),
    store.list(viewer, "shootDays"),
    store.list(viewer, "deliverables"),
    store.list(viewer, "invoices"),
    store.list(viewer, "crew"),
    store.list(viewer, "clients"),
  ]);
  const q = question.toLowerCase();
  const terms = words(question).filter((word) => !STOP.has(word));
  const projectName = (id: string) => projects.find((row) => row.id === id)?.name ?? "a project";
  const matchesProject = projects.filter((project) => terms.some((term) => project.name.toLowerCase().includes(term) || (project.code?.toLowerCase() ?? "") === term || clients.find((c) => c.id === project.clientId)?.name.toLowerCase().includes(term)));
  const scope = (projectId: string) => !matchesProject.length || matchesProject.some((project) => project.id === projectId);
  const lines: string[] = [];
  const sources: Source[] = [];

  if (/shoot|weather|call sheet|filming/.test(q)) {
    const upcoming = shootDays.filter((day) => day.date >= today() && scope(day.projectId)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
    if (upcoming.length) {
      lines.push(`Upcoming shoots${matchesProject.length ? ` for ${matchesProject.map((p) => p.name).join(", ")}` : ""}:`);
      for (const day of upcoming) {
        lines.push(`- ${formatDate(day.date)}: ${projectName(day.projectId)}, ${day.location}, call ${day.callTime}. Weather ${day.weatherRisk === "poor" ? "looks poor" : day.weatherRisk === "watch" ? "is on watch" : "looks fine"}${day.backupDate ? `, backup ${formatDate(day.backupDate)}` : ""}.`);
        sources.push({ label: `Shoot day ${formatDate(day.date)}`, href: `/production/${day.id}` });
      }
    }
  }
  if (/overdue|late|behind|blocked|stuck|task|to do|todo/.test(q)) {
    const late = tasks.filter((task) => task.status !== "done" && task.due && task.due < today() && scope(task.projectId)).slice(0, 6);
    const blocked = tasks.filter((task) => task.status === "blocked" && scope(task.projectId)).slice(0, 4);
    if (late.length) lines.push(`${late.length} task${late.length === 1 ? " is" : "s are"} past due:`, ...late.map((task) => `- ${task.title} (${projectName(task.projectId)}, due ${formatDate(task.due!)})`));
    if (blocked.length) lines.push(`Stuck: ${blocked.map((task) => task.title).join("; ")}.`);
    for (const task of [...late, ...blocked].slice(0, 4)) sources.push({ label: task.title, href: `/projects/${task.projectId}?tab=tasks` });
  }
  if (/invoice|paid|owe|payment|money/.test(q)) {
    if (!invoices.length) lines.push("You don't have access to invoices.");
    const open = invoices.filter((row) => row.status !== "paid" && row.status !== "draft" && scope(row.projectId));
    if (open.length) {
      lines.push(`${open.length} invoice${open.length === 1 ? "" : "s"} unpaid:`, ...open.slice(0, 6).map((row) => `- ${row.number}: ${formatMoney(row.amount.amountCents, row.amount.currency)}, due ${formatDate(row.due)} (${optionLabel("invoiceStatus", row.status)})`));
      sources.push({ label: "Invoices", href: viewer.role === "client" ? "/portal/client/invoices" : "/finance" });
    }
  }
  if (/deliver|cut|edit|review|final/.test(q)) {
    const open = deliverables.filter((row) => row.status !== "delivered" && scope(row.projectId)).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);
    if (open.length) {
      lines.push("Deliverables in progress:", ...open.map((row) => `- ${row.title} (${projectName(row.projectId)}): ${optionLabel("deliverableStatus", row.status)}, due ${formatDate(row.due)}`));
      sources.push({ label: "Deliverables", href: viewer.role === "client" ? "/portal/client/deliverables" : "/post" });
    }
  }
  if (/crew|drone|sound|camera|dp|photographer|editor|who/.test(q) && crew.length && (viewer.role === "leadership" || viewer.role === "employee")) {
    const roleTerms = terms.filter((term) => crew.some((member) => member.roles.join(" ").toLowerCase().includes(term)));
    const found = crew.filter((member) => roleTerms.some((term) => member.roles.join(" ").toLowerCase().includes(term)) || terms.some((term) => member.baseTown.toLowerCase() === term)).slice(0, 6);
    if (found.length) {
      lines.push("Crew who match:", ...found.map((member) => `- ${member.name}, ${member.role}, based in ${member.baseTown}${member.rating ? `, rated ${member.rating}/5` : ""}`));
      sources.push({ label: "Crew database", href: "/crew" });
    }
  }
  if (!lines.length && matchesProject.length) {
    for (const project of matchesProject.slice(0, 3)) {
      const open = tasks.filter((task) => task.projectId === project.id && task.status !== "done").length;
      lines.push(`${project.name}: ${optionLabel("projectStage", project.stage)}${project.health ? `, ${optionLabel("health", project.health).toLowerCase()}` : ""}. Next: ${project.nextMilestone}. ${open} open task${open === 1 ? "" : "s"}. Runs ${formatDate(project.startDate)} to ${formatDate(project.endDate)}.`);
      sources.push({ label: project.name, href: viewer.role === "client" ? "/portal/client" : `/projects/${project.id}` });
    }
  }
  const text = lines.length
    ? lines.join("\n")
    : "I couldn't find anything on that in the records you can see. Try naming a project, client or crew role, or ask about shoots, tasks, deliverables or invoices.";
  // For the live model: a compact view of everything this person can see, so it can answer questions the keyword search misses.
  const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? "";
  const snapshot = [
    `Today is ${formatDate(today())}. The person asking is ${viewer.role === "leadership" ? "in Leadership & Ops" : `a ${viewer.role}`}.`,
    "PROJECTS:",
    ...projects.slice(0, 40).map((p) => `- ${p.name} (${clientName(p.clientId)}): ${optionLabel("projectStage", p.stage)}, ${formatDate(p.startDate)} to ${formatDate(p.endDate)}. Next: ${p.nextMilestone}. Open tasks: ${tasks.filter((t) => t.projectId === p.id && t.status !== "done").length}.`),
    "UPCOMING SHOOTS:",
    ...shootDays.filter((d) => d.date >= today()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 15).map((d) => `- ${formatDate(d.date)} ${projectName(d.projectId)} at ${d.location}, call ${d.callTime}, weather ${d.weatherRisk}`),
    "OPEN TASKS (first 40):",
    ...tasks.filter((t) => t.status !== "done").slice(0, 40).map((t) => `- ${t.title} (${projectName(t.projectId)}, ${t.status}${t.due ? `, due ${formatDate(t.due)}` : ""})`),
    "DELIVERABLES IN PROGRESS:",
    ...deliverables.filter((d) => d.status !== "delivered").slice(0, 25).map((d) => `- ${d.title} (${projectName(d.projectId)}): ${optionLabel("deliverableStatus", d.status)}, due ${formatDate(d.due)}`),
    ...(invoices.length ? ["UNPAID INVOICES:", ...invoices.filter((i) => i.status !== "paid").slice(0, 20).map((i) => `- ${i.number} ${clientName(i.clientId)}: ${formatMoney(i.amount.amountCents, i.amount.currency)}, due ${formatDate(i.due)}, ${optionLabel("invoiceStatus", i.status)}`)] : []),
    ...(crew.length && (viewer.role === "leadership" || viewer.role === "employee") ? ["CREW:", ...crew.slice(0, 40).map((c) => `- ${c.name}: ${c.roles.join(", ")}, ${c.baseTown}`)] : []),
  ].join("\n");
  return { text, sources: sources.slice(0, 6), context: lines.join("\n") || "(no matching records)", snapshot };
}
