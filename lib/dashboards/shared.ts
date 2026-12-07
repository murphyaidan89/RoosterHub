import { addDays, differenceInCalendarDays, format, parseISO, subMonths } from "date-fns";

import type { Currency } from "@/lib/money";
import type {
  CrewBooking,
  Invoice,
  IsoDate,
  Money,
  Project,
  ProjectHealth,
  ProjectStage,
  ProjectTemplate,
  ShootDay,
} from "@/lib/data/types";
import { PROJECT_STAGES, PROJECT_TEMPLATES } from "@/lib/data/types";

export const STAGE_LABELS: Record<ProjectStage, string> = {
  lead: "Lead",
  estimate_sent: "Estimate sent",
  pre_production: "Pre-production",
  shoot_week: "Shoot week",
  post: "Post",
  delivered: "Delivered",
  wrapped: "Wrapped",
};

export const TEMPLATE_LABELS: Record<ProjectTemplate, string> = {
  golf: "Golf course",
  sports_event: "Sports event",
  hospitality: "Hospitality",
  other: "Other",
};

export const HEALTH_LABELS: Record<ProjectHealth, string> = {
  on_track: "On track",
  at_risk: "At risk",
  off_track: "Off track",
};

/** Live work: won and not yet wrapped (leads and wrapped projects aren't "active"). */
export const ACTIVE_STAGES: readonly ProjectStage[] = ["pre_production", "shoot_week", "post", "delivered"];

export function isActive(project: Pick<Project, "stage">): boolean {
  return ACTIVE_STAGES.includes(project.stage);
}

export type CountRow = { key: string; label: string; count: number };

export function countByStage(projects: Project[]): CountRow[] {
  return PROJECT_STAGES.map((stage) => ({
    key: stage,
    label: STAGE_LABELS[stage],
    count: projects.filter((project) => project.stage === stage).length,
  }));
}

export function countByTemplate(projects: Project[]): CountRow[] {
  return PROJECT_TEMPLATES.map((template) => ({
    key: template,
    label: TEMPLATE_LABELS[template],
    count: projects.filter((project) => project.template === template).length,
  })).filter((row) => row.count > 0);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return differenceInCalendarDays(parseISO(to), parseISO(from));
}

export function plusDays(date: IsoDate, days: number): IsoDate {
  return format(addDays(parseISO(date), days), "yyyy-MM-dd");
}

export function withinNextDays(date: IsoDate, today: IsoDate, days: number): boolean {
  return date >= today && date <= plusDays(today, days);
}

/** Totals per currency, EUR first. Never adds euros to pounds. */
export function sumMoney(items: Money[]): Money[] {
  const totals = new Map<Currency, number>();
  for (const item of items) totals.set(item.currency, (totals.get(item.currency) ?? 0) + item.amountCents);
  const order: Currency[] = ["EUR", "GBP", "USD"];
  return order.filter((currency) => totals.has(currency)).map((currency) => ({ currency, amountCents: totals.get(currency)! }));
}

/** EUR total of a list, for single-figure tiles; other currencies are shown alongside. */
export function eurTotal(items: Money[]): Money {
  return sumMoney(items).find((money) => money.currency === "EUR") ?? { currency: "EUR", amountCents: 0 };
}

export type InvoiceState = "draft" | "due" | "overdue" | "paid";

export function invoiceState(invoice: Pick<Invoice, "status" | "due">, today: IsoDate): InvoiceState {
  if (invoice.status === "paid") return "paid";
  if (invoice.status === "draft") return "draft";
  return invoice.due < today ? "overdue" : "due";
}

/** Month buckets, oldest first, e.g. [{ key: "2026-07", label: "Jul" }, …]. */
export function lastMonths(today: IsoDate, count: number): { key: string; label: string }[] {
  const base = parseISO(today);
  return Array.from({ length: count }, (_, i) => {
    const month = subMonths(base, count - 1 - i);
    return { key: format(month, "yyyy-MM"), label: format(month, "MMM") };
  });
}

export type UpcomingShoot = {
  id: string;
  date: IsoDate;
  backupDate: IsoDate | null;
  projectName: string;
  location: string;
  callTime: string;
  weatherRisk: ShootDay["weatherRisk"];
  callSheet: ShootDay["callSheet"];
  crewConfirmed: number;
  crewBooked: number;
};

/** Staff view of the next shoots, with crew confirmed out of crew booked. */
export function upcomingShoots(
  shootDays: ShootDay[],
  projects: Project[],
  bookings: CrewBooking[],
  today: IsoDate,
  days: number,
): UpcomingShoot[] {
  const projectName = new Map(projects.map((project) => [project.id, project.name]));
  return shootDays
    .filter((shoot) => withinNextDays(shoot.date, today, days))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((shoot) => {
      const forShoot = bookings.filter((booking) => booking.shootDayId === shoot.id && booking.status !== "released");
      return {
        id: shoot.id,
        date: shoot.date,
        backupDate: shoot.backupDate,
        projectName: projectName.get(shoot.projectId) ?? "Project",
        location: shoot.location,
        callTime: shoot.callTime,
        weatherRisk: shoot.weatherRisk,
        callSheet: shoot.callSheet,
        crewConfirmed: forShoot.filter((booking) => booking.status === "confirmed").length,
        crewBooked: forShoot.length,
      };
    });
}

