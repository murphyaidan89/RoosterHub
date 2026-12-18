import { BUDGET_SECTIONS, type BudgetLine, type BudgetSection, type Money } from "@/lib/db/types";
import type { Currency } from "@/lib/money";

/**
 * The maths behind a project's budget sheet (the Budget tab), in one place so
 * the sheet, the server and the seed agree.
 *
 * - A line's estimate is units × time × rate. With no rate it's a lump sum.
 * - Subtotal = every line's estimate. Production fee and insurance are
 *   percentages of the subtotal. Total = subtotal + fee + insurance = the
 *   project's budget (what the client pays).
 * - Spent = every line's actual, plus insurance at the same rate.
 * - Forecast at wrap = each line's actual if it has one, otherwise its
 *   estimate, plus insurance. Margin = total − forecast.
 */

export type SheetLine = Pick<BudgetLine, "category" | "estimate" | "actual" | "units" | "time" | "rate"> & { final?: boolean | null };

export type SheetTotals = {
  currency: Currency;
  subtotal: number;
  actualLines: number;
  forecastLines: number;
  fee: number;
  insurance: number;
  /** Client price: subtotal + fee + insurance. */
  total: number;
  actualCost: number;
  forecastCost: number;
  margin: number;
  marginPct: number;
  bySection: { section: BudgetSection; estimate: number; actual: number; lines: number }[];
};

/** Older lines used the rate-card categories; show them in the matching section. */
const LEGACY: Record<string, BudgetSection> = { crew: "production", kit: "equipment" };

export function sectionOf(category: string): BudgetSection {
  if ((BUDGET_SECTIONS as readonly string[]).includes(category)) return category as BudgetSection;
  return LEGACY[category] ?? "other";
}

/** Units × time × rate, in cents. Blank units or time count as 1. */
export function lineEstimateCents(units: number | null, time: number | null, rateCents: number): number {
  return Math.round((units ?? 1) * (time ?? 1) * rateCents);
}

/**
 * What the line is expected to cost by wrap. Spend logged so far only counts
 * once it passes the estimate, until the line is marked final (all its costs
 * are in): then the actual is the forecast, under or over.
 */
export function lineForecastCents(line: Pick<SheetLine, "estimate" | "actual" | "final">): number {
  if (line.final) return line.actual.amountCents;
  return Math.max(line.actual.amountCents, line.estimate.amountCents);
}

const pctOf = (cents: number, pct: number | null | undefined) => Math.round((cents * (pct ?? 0)) / 100);

export function sheetTotals(lines: SheetLine[], feePct: number | null | undefined, insurancePct: number | null | undefined, currency: Currency = "EUR"): SheetTotals {
  const subtotal = lines.reduce((sum, line) => sum + line.estimate.amountCents, 0);
  const actualLines = lines.reduce((sum, line) => sum + line.actual.amountCents, 0);
  const forecastLines = lines.reduce((sum, line) => sum + lineForecastCents(line), 0);
  const fee = pctOf(subtotal, feePct);
  const insurance = pctOf(subtotal, insurancePct);
  const total = subtotal + fee + insurance;
  const actualCost = actualLines + pctOf(actualLines, insurancePct);
  const forecastCost = forecastLines + pctOf(forecastLines, insurancePct);
  const margin = total - forecastCost;
  const bySection = BUDGET_SECTIONS.map((section) => {
    const mine = lines.filter((line) => sectionOf(line.category) === section);
    return {
      section,
      estimate: mine.reduce((sum, line) => sum + line.estimate.amountCents, 0),
      actual: mine.reduce((sum, line) => sum + line.actual.amountCents, 0),
      lines: mine.length,
    };
  });
  return {
    currency,
    subtotal,
    actualLines,
    forecastLines,
    fee,
    insurance,
    total,
    actualCost,
    forecastCost,
    margin,
    marginPct: total ? Math.round((margin / total) * 1000) / 10 : 0,
    bySection,
  };
}

/** The project financials the sheet's totals stand for. */
export function financialsFromSheet(totals: SheetTotals): { budget: Money; actualCost: Money; forecastCost: Money } {
  const m = (amountCents: number): Money => ({ amountCents, currency: totals.currency });
  return { budget: m(totals.total), actualCost: m(totals.actualCost), forecastCost: m(totals.forecastCost) };
}

/**
 * The production fee (%) that makes the sheet's total match an agreed price
 * to the cent. Null when there's no price or the costs already exceed it.
 */
export function feeToMatch(subtotalCents: number, insurancePct: number, agreedCents: number): number | null {
  if (subtotalCents <= 0 || agreedCents <= 0) return null;
  const feeCents = agreedCents - subtotalCents - pctOf(subtotalCents, insurancePct);
  if (feeCents <= 0) return null;
  return Math.round((feeCents / subtotalCents) * 100 * 1e6) / 1e6;
}

export const DEFAULT_FEE_PCT = 15;
export const DEFAULT_INSURANCE_PCT = 2;

/* ------------------------------------------------------------------ */
/* Starting lines                                                       */
/* ------------------------------------------------------------------ */

export type StarterLine = {
  category: BudgetSection;
  description: string;
  units: number;
  unitLabel: string;
  time: number;
  timeLabel: string;
  /** Matched to the rate card by name for the cost; else the fallback (whole euros). */
  rateCardItem?: string;
  fallbackRate: number;
};

type RateLookup = (item: string) => Money | undefined;

/**
 * A traditional production budget's lines for a project: pre-production,
 * the shoot crew from the package (one line per role, × shoot days),
 * equipment, post, travel and music. Rates come from the rate card's cost
 * where the names match. Everything is editable afterwards.
 */
export function starterLines(input: { shootDays: number; crewRoles: string[]; deliverables: number; premiumMusic: boolean }): StarterLine[] {
  const days = Math.max(1, input.shootDays);
  const roles = input.crewRoles.length ? input.crewRoles : ["Producer", "Director of photography", "Camera assistant"];
  const counted = new Map<string, number>();
  for (const role of roles) counted.set(role, (counted.get(role) ?? 0) + 1);
  const crew: StarterLine[] = [...counted].map(([role, count]) => ({
    category: "production",
    description: role,
    units: count,
    unitLabel: "crew",
    time: days,
    timeLabel: "days",
    rateCardItem: role === "Drone pilot" ? "Drone pilot (with drone)" : role,
    fallbackRate: 450,
  }));
  const edit = Math.max(2, Math.ceil(input.deliverables / 3) + days);
  return [
    { category: "pre_production", description: "Producer (prep)", units: 1, unitLabel: "crew", time: Math.max(2, days), timeLabel: "days", rateCardItem: "Producer", fallbackRate: 340 },
    { category: "pre_production", description: "Recce", units: 1, unitLabel: "crew", time: 1, timeLabel: "days", rateCardItem: "Director of photography", fallbackRate: 600 },
    ...crew,
    { category: "production", description: "Meals and craft service", units: 1, unitLabel: "allow", time: days, timeLabel: "days", fallbackRate: 150 },
    { category: "production", description: "Production supplies and expendables", units: 1, unitLabel: "allow", time: days, timeLabel: "days", fallbackRate: 60 },
    { category: "talent", description: "Location fee", units: 1, unitLabel: "location", time: days, timeLabel: "days", fallbackRate: 0 },
    { category: "equipment", description: "Cinema camera package", units: 1, unitLabel: "kit", time: days, timeLabel: "days", rateCardItem: "Cinema camera package", fallbackRate: 350 },
    { category: "equipment", description: "Lighting package", units: 1, unitLabel: "kit", time: days, timeLabel: "days", rateCardItem: "Lighting package", fallbackRate: 220 },
    { category: "equipment", description: "Gimbal and slider", units: 1, unitLabel: "kit", time: days, timeLabel: "days", rateCardItem: "Gimbal and slider", fallbackRate: 80 },
    { category: "equipment", description: "Hard drives", units: 2, unitLabel: "drives", time: 1, timeLabel: "each", fallbackRate: 120 },
    { category: "post", description: "Editor", units: 1, unitLabel: "crew", time: edit, timeLabel: "days", rateCardItem: "Editor", fallbackRate: 330 },
    { category: "post", description: "Colour grade", units: 1, unitLabel: "crew", time: 1, timeLabel: "days", rateCardItem: "Colour grade", fallbackRate: 450 },
    { category: "post", description: "Sound mix", units: 1, unitLabel: "crew", time: 1, timeLabel: "days", rateCardItem: "Sound mix", fallbackRate: 400 },
    { category: "post", description: "Captions and subtitles", units: Math.max(1, input.deliverables), unitLabel: "videos", time: 1, timeLabel: "each", rateCardItem: "Captions and subtitles", fallbackRate: 15 },
    { category: "travel", description: "Mileage", units: 1, unitLabel: "vehicle", time: 200, timeLabel: "miles", rateCardItem: "Mileage", fallbackRate: 0.42 },
    { category: "travel", description: "Hotel nights", units: Math.max(1, Math.ceil(roles.length / 2)), unitLabel: "rooms", time: Math.max(0, days - 1), timeLabel: "nights", rateCardItem: "Hotel night", fallbackRate: 140 },
    input.premiumMusic
      ? { category: "licence", description: "Premium music licence", units: 1, unitLabel: "track", time: 1, timeLabel: "each", rateCardItem: "Premium music licence", fallbackRate: 900 }
      : { category: "licence", description: "Library music licence", units: 1, unitLabel: "track", time: 1, timeLabel: "each", rateCardItem: "Library music licence", fallbackRate: 120 },
  ];
}

/** Starter lines priced, ready to save as budget lines. */
export function pricedStarterLines(lines: StarterLine[], lookup: RateLookup, currency: Currency, projectId: string) {
  return lines.map((line, index) => {
    const card = line.rateCardItem ? lookup(line.rateCardItem) : undefined;
    const rateCents = card && card.currency === currency ? card.amountCents : Math.round(line.fallbackRate * 100);
    const estimate = lineEstimateCents(line.units, line.time, rateCents);
    return {
      projectId,
      category: line.category,
      description: line.description,
      units: line.units,
      unitLabel: line.unitLabel,
      time: line.time,
      timeLabel: line.timeLabel,
      rate: { amountCents: rateCents, currency },
      estimate: { amountCents: estimate, currency },
      actual: { amountCents: 0, currency },
      sortOrder: (index + 1) * 10,
      notes: null,
    };
  });
}
