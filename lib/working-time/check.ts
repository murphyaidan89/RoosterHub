import { JURISDICTIONS, type Jurisdiction, type JurisdictionCode } from "./rules";

/**
 * Checks a shoot day's schedule against the working time rules of where it is.
 * Pure functions (no database), so the shoot day page, the production list
 * and tests all use the same logic. Findings warn; nothing here blocks saving.
 */

export type Severity = "law" | "agreement" | "info";

export type Finding = {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  fix?: string;
};

export type DayInput = {
  id: string;
  projectId: string;
  date: string; // YYYY-MM-DD
  callTime: string;
  lunch?: string | null;
  wrapTime?: string | null;
  runningOrder?: { time: string; item: string }[] | null;
  location?: string | null;
  dayNumber?: number;
};

export type BookingInput = { crewId: string; shootDayId: string; status: string; backup: boolean };

export type CheckInput = {
  day: DayInput;
  code: JurisdictionCode;
  /** Every shoot day the hub knows about, for turnaround and weekly rest. */
  allDays: DayInput[];
  bookings: BookingInput[];
  crewNames?: Record<string, string>;
  /** Assumed lunch length when the schedule doesn't say. */
  lunchMinutes?: number;
};

export type CheckResult = { jurisdiction: Jurisdiction; findings: Finding[]; hours: { span: number; worked: number } | null };

/** "07:30" → 450. Returns null for anything that isn't a time. */
export function minutes(time: string | null | undefined): number | null {
  const match = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(time ?? "");
  if (!match) return null;
  const [h, m] = [Number(match[1]), Number(match[2])];
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export function clock(total: number): string {
  const day = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${String(Math.floor(day / 60)).padStart(2, "0")}:${String(day % 60).padStart(2, "0")}`;
}

const hrs = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m ? `${h}h ${String(m).padStart(2, "0")}m` : `${h}h`;
};

const dayIndex = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

/** Call and wrap in minutes from the day's midnight; a wrap earlier than call means it ran past midnight. */
export function span(day: Pick<DayInput, "callTime" | "wrapTime">): { call: number; wrap: number } | null {
  const call = minutes(day.callTime);
  const wrap = minutes(day.wrapTime);
  if (call === null || wrap === null) return null;
  return { call, wrap: wrap <= call ? wrap + 1440 : wrap };
}

const BREAK_WORDS = /\b(lunch|break|meal|dinner|food|tea|coffee|breakfast|catering)\b/i;

/** Breaks in the day, from the lunch field and running order items that read like a break, as minutes after midnight. */
export function breaks(day: DayInput, lunchMinutes: number): { start: number; minutes: number; label: string }[] {
  const call = minutes(day.callTime);
  const found = new Map<number, { start: number; minutes: number; label: string }>();
  const add = (time: string, label: string) => {
    let start = minutes(time);
    if (start === null) return;
    if (call !== null && start < call) start += 1440;
    const isLunch = /lunch|meal|dinner/i.test(label);
    if (!found.has(start)) found.set(start, { start, minutes: isLunch ? lunchMinutes : 15, label });
  };
  if (day.lunch) add(day.lunch, "Lunch");
  for (const row of day.runningOrder ?? []) if (BREAK_WORDS.test(row.item)) add(row.time, row.item);
  return [...found.values()].sort((a, b) => a.start - b.start);
}

/** Crew working each day, excluding backup-date pencils and released or declined bookings. */
function crewOn(bookings: BookingInput[], shootDayId: string): Set<string> {
  return new Set(bookings.filter((row) => row.shootDayId === shootDayId && !row.backup && row.status !== "released" && row.status !== "declined").map((row) => row.crewId));
}

export function checkShootDay(input: CheckInput): CheckResult {
  const jurisdiction = JURISDICTIONS[input.code];
  const law = jurisdiction.statutory;
  const deal = jurisdiction.crewAgreement;
  const lunchMinutes = input.lunchMinutes ?? deal?.lunchMinutes ?? 60;
  const { day } = input;
  const findings: Finding[] = [];
  const times = span(day);
  const call = minutes(day.callTime);
  const dayBreaks = breaks(day, lunchMinutes);

  if (call === null) {
    findings.push({ id: "no-call", severity: "info", title: "No call time yet", detail: "Add a call time to check this day against the working time rules." });
    return { jurisdiction, findings, hours: null };
  }

  // --- Length of the day ---------------------------------------------------
  let worked: number | null = null;
  if (!times) {
    findings.push({
      id: "no-wrap",
      severity: "info",
      title: "No wrap time yet",
      detail: `Add a wrap time to check the length of the day and the turnaround. ${deal ? `A standard day here is ${deal.standardDayText.charAt(0).toLowerCase()}${deal.standardDayText.slice(1)}` : ""}`.trim(),
      fix: deal ? `Wrap by ${clock(call + deal.standardDayHours * 60)} for a standard ${deal.standardDayHours}-hour day.` : undefined,
    });
  } else {
    const length = times.wrap - times.call;
    const inside = dayBreaks.filter((row) => row.start > times.call && row.start < times.wrap);
    worked = length - inside.reduce((sum, row) => sum + Math.min(row.minutes, times.wrap - row.start), 0);
    const maxBeforeRest = (24 - law.dailyRestHours) * 60;
    if (length > maxBeforeRest) {
      findings.push({
        id: "day-too-long",
        severity: "law",
        title: `${hrs(length)} from call to wrap`,
        detail: `That leaves under ${law.dailyRestHours} hours' rest in the same 24 hours, below the legal daily rest. Film and TV production can depart from this only with equivalent compensatory rest.`,
        fix: `Wrap by ${clock(times.call + maxBeforeRest)} at the latest, split the day, or plan compensatory rest before the next call.`,
      });
    } else if (deal && length > deal.longDayHours * 60) {
      findings.push({
        id: "day-long",
        severity: "agreement",
        title: `${hrs(length)} from call to wrap`,
        detail: `Longer than the ${deal.longDayHours} hours ${deal.name.split(" (")[0].split(",")[0]} treats as the limit outside exceptional circumstances. Overtime applies after ${deal.standardDayHours} hours.`,
        fix: `Wrap by ${clock(times.call + deal.longDayHours * 60)}, or move set-ups to another day.`,
      });
    } else if (deal && length > deal.standardDayHours * 60) {
      findings.push({
        id: "overtime",
        severity: "info",
        title: `${hrs(length - deal.standardDayHours * 60)} of overtime`,
        detail: `A standard day is ${deal.standardDayHours} hours call to wrap; budget overtime for the rest.`,
        fix: `Wrap at ${clock(times.call + deal.standardDayHours * 60)} to avoid overtime.`,
      });
    }
    if (times.wrap > 1440) {
      findings.push({ id: "past-midnight", severity: "info", title: "Wrap is after midnight", detail: "Crew agreements pay a premium after midnight, and the next day's turnaround starts late." });
    }
  }

  // --- Breaks --------------------------------------------------------------
  const end = times?.wrap ?? null;
  const midDay = dayBreaks.filter((row) => row.start > call && (end === null || row.start < end));
  for (const rule of law.breaks) {
    // Only matters when the day is (or may be) longer than the stretch allowed.
    if (end !== null && end - call <= rule.afterHours * 60) continue;
    const deadline = call + rule.afterHours * 60;
    // Breaks that start in time count towards it (Ireland lets the 15 minutes count towards the 30).
    const given = midDay.filter((row) => row.start <= deadline).reduce((sum, row) => sum + row.minutes, 0);
    if (given < rule.minutes) {
      const first = midDay[0];
      findings.push({
        id: `break-${rule.afterHours}`,
        severity: "law",
        title: !first
          ? "No break in the schedule"
          : first.start <= deadline
            ? `Only ${given} minutes of break by ${clock(deadline)}`
            : `First break at ${clock(first.start)} is more than ${hrs(rule.afterHours * 60)} after call`,
        detail: `${rule.note ?? `A ${rule.minutes}-minute break is due within ${rule.afterHours} hours.`} Film and TV production can depart from this only with an equivalent break, so a tea break on set covers it.`,
        fix: `Schedule a ${rule.minutes}-minute break (or lunch) by ${clock(deadline)}.`,
      });
      break; // one break warning is enough; fixing the first fixes the rest
    }
  }
  if (deal && (end === null || end - call > 6 * 60)) {
    const lunch = midDay.find((row) => /lunch|meal|dinner/i.test(row.label));
    const latest = call + deal.lunchLatestHours * 60;
    const earliest = deal.lunchEarliestHours !== null ? call + deal.lunchEarliestHours * 60 : null;
    if (!lunch) {
      findings.push({
        id: "no-lunch",
        severity: "agreement",
        title: "No lunch in the schedule",
        detail: `${deal.name} expects lunch ${earliest !== null ? `between ${clock(earliest)} and ` : "by "}${clock(latest)} for this call time.`,
        fix: `Add lunch at ${clock(earliest ?? latest - 60)} in the lunch field or the running order.`,
      });
    } else if (lunch.start > latest) {
      findings.push({
        id: "lunch-late",
        severity: "agreement",
        title: `Lunch at ${clock(lunch.start)} is late`,
        detail: `${deal.name} expects lunch no more than ${hrs(deal.lunchLatestHours * 60)} after call, so by ${clock(latest)}. Late lunches carry a penalty.`,
        fix: `Move lunch to ${clock(earliest ?? latest - 30)}–${clock(latest)}.`,
      });
    } else if (earliest !== null && lunch.start < earliest) {
      findings.push({
        id: "lunch-early",
        severity: "info",
        title: `Lunch at ${clock(lunch.start)} is early`,
        detail: `${deal.name} puts lunch no earlier than ${hrs(deal.lunchEarliestHours! * 60)} after call (${clock(earliest)}). An early lunch leaves a long afternoon without a break.`,
        fix: `Move lunch to ${clock(earliest)}–${clock(latest)}, or add an afternoon break.`,
      });
    }
  }

  // --- Turnaround and weekly rest (per crew member) ------------------------
  const crew = crewOn(input.bookings, day.id);
  const index = dayIndex(day.date);
  const name = (id: string) => input.crewNames?.[id] ?? "A crew member";
  const restNeeded = Math.max(law.dailyRestHours, deal?.turnaroundHours ?? 0) * 60;

  // Pairs of days to compare: the same crew on the day before or after, or, when
  // nobody is booked yet, the same project's day before or after.
  const neighbours = (offset: number) => {
    const out: { other: DayInput; who: string[] }[] = [];
    for (const other of input.allDays) {
      if (other.id === day.id || dayIndex(other.date) !== index + offset) continue;
      const shared = [...crewOn(input.bookings, other.id)].filter((id) => crew.has(id));
      if (shared.length) out.push({ other, who: shared });
      else if (crew.size === 0 && other.projectId === day.projectId) out.push({ other, who: [] });
    }
    return out;
  };

  const turnaround = (earlier: DayInput, later: DayInput, who: string[], direction: "before" | "after") => {
    const first = span(earlier);
    const nextCall = minutes(later.callTime);
    if (!first || nextCall === null) return;
    const rest = nextCall + 1440 - first.wrap;
    if (rest >= restNeeded) return;
    const people = who.length ? `${who.slice(0, 3).map(name).join(", ")}${who.length > 3 ? ` and ${who.length - 3} more` : ""}` : "The crew";
    const otherLabel = (direction === "before" ? earlier : later).location ?? "the other shoot";
    const sameProject = earlier.projectId === later.projectId;
    const legal = rest < law.dailyRestHours * 60;
    findings.push({
      id: `turnaround-${direction}`,
      severity: legal ? "law" : "agreement",
      title: `${hrs(Math.max(rest, 0))} turnaround ${direction === "before" ? "from the day before" : "to the next day"}`,
      detail: `${people} wrap${who.length === 1 ? "s" : ""} at ${clock(first.wrap)} and call${who.length === 1 ? "s" : ""} at ${clock(nextCall)}${sameProject ? "" : ` (${otherLabel})`}. ${legal ? `The legal minimum is ${law.dailyRestHours} hours' rest` : `Crew agreements expect ${deal?.turnaroundHours} hours`}${legal ? "; film and TV can depart from it only with equivalent compensatory rest" : ""}.`,
      fix:
        direction === "before"
          ? `Call no earlier than ${clock(first.wrap + restNeeded)} on this day, or wrap the day before by ${clock(nextCall + 1440 - restNeeded)}.`
          : `Wrap by ${clock(nextCall + 1440 - restNeeded)} on this day, or call the next day at ${clock(first.wrap + restNeeded)} or later.`,
    });
  };
  for (const { other, who } of neighbours(-1)) turnaround(other, day, who, "before");
  for (const { other, who } of neighbours(1)) turnaround(day, other, who, "after");

  // Weekly rest: anyone working 7 days in a row has had no full day off.
  const worksOn = (crewId: string | null, offset: number) =>
    input.allDays.some((other) => dayIndex(other.date) === index + offset && (crewId ? crewOn(input.bookings, other.id).has(crewId) : other.projectId === day.projectId));
  const streak = (crewId: string | null) => {
    let back = 0;
    while (worksOn(crewId, -(back + 1))) back++;
    let forward = 0;
    while (worksOn(crewId, forward + 1)) forward++;
    return back + forward + 1;
  };
  const streaks = (crew.size ? [...crew] : [null]).map((id) => ({ id, days: streak(id) })).filter((row) => row.days >= 6);
  const longest = streaks.sort((a, b) => b.days - a.days)[0];
  if (longest) {
    const who = longest.id ? name(longest.id) : "The crew";
    findings.push({
      id: "weekly-rest",
      severity: longest.days >= 7 ? "law" : "info",
      title: `${who} work${longest.id ? "s" : ""} ${longest.days} days in a row`,
      detail:
        longest.days >= 7
          ? `No day off in 7. The rule here: ${law.weeklyRest.text}`
          : `A 6th consecutive day is usually paid at a premium. The rule here: ${law.weeklyRest.text}`,
      fix: longest.days >= 7 ? "Give a full day off in the run, or swap in other crew for one of the days." : undefined,
    });
  }

  const order: Record<Severity, number> = { law: 0, agreement: 1, info: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  return { jurisdiction, findings, hours: times ? { span: (times.wrap - times.call) / 60, worked: (worked ?? 0) / 60 } : null };
}

/** True when a day has something the producer should fix (not just information). */
export const needsAttention = (result: CheckResult) => result.findings.some((row) => row.severity !== "info");
