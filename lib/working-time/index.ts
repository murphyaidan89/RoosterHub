import { checkShootDay, type BookingInput, type CheckResult, type DayInput } from "./check";
import { detectJurisdiction, type Detected } from "./country";

export { checkShootDay, needsAttention, type CheckResult, type Finding, type Severity } from "./check";
export { GUIDANCE_LABEL, JURISDICTIONS } from "./rules";

type Place = { id: string; name: string; address: string; lat: number; lng: number };

export type DayCheck = CheckResult & { detected: Detected };

/** Checks the given shoot days, each against the rules of its own location's country. */
export function checkDays(
  targets: (DayInput & { locationId?: string | null })[],
  context: { allDays: DayInput[]; locations: Place[]; bookings: BookingInput[]; crewNames?: Record<string, string> },
): Map<string, DayCheck> {
  const places = new Map(context.locations.map((row) => [row.id, row]));
  const out = new Map<string, DayCheck>();
  for (const day of targets) {
    const place = day.locationId ? (places.get(day.locationId) ?? null) : null;
    const detected = detectJurisdiction(place, day.location ?? "");
    out.set(day.id, { ...checkShootDay({ day, code: detected.code, allDays: context.allDays, bookings: context.bookings, crewNames: context.crewNames }), detected });
  }
  return out;
}
