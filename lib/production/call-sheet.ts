import type { DayForecast } from "@/integrations/weather";
import { formatDate } from "@/lib/dates";
import type { Crew, CrewBooking, Location, Profile, Project, ShootDay } from "@/lib/db/types";
import { projectTitle } from "@/lib/projects/code";

/**
 * The call sheet itself, built from the shoot day's records. Plain text, so
 * it reads the same in the hub, in the crew email and when printed. Never
 * includes rates, budgets or internal notes (CLAUDE.md rule 1): only what a
 * freelancer is allowed to see.
 */
export type CallSheetInput = {
  version: number;
  project: (Pick<Project, "name"> & Partial<Pick<Project, "code">>) | null;
  clientName: string | null;
  /** Kit booked for the day (no costs). */
  kit?: { name: string; category: string; broughtBy: string | null }[];
  shoot: Pick<ShootDay, "date" | "location" | "callTime" | "firstShot" | "lunch" | "wrapTime" | "outdoor" | "runningOrder" | "dayNumber">;
  location: Pick<Location, "name" | "address" | "lat" | "lng" | "parking" | "reportTo" | "rules" | "what3words" | "nearestAe" | "contactName" | "contactPhone"> | null;
  crew: { booking: Pick<CrewBooking, "role">; member: (Pick<Crew, "name" | "phone"> & { email?: string | null }) | null }[];
  producer: Pick<Profile, "fullName" | "phone"> | null;
  forecast: DayForecast | null;
  /** Safety and on-the-day notes (AI-drafted when live; labelled). */
  notes: string | null;
  nearestAe?: string | null;
};

const line = (label: string, value: string | null | undefined) => (value ? `${label}: ${value}` : null);

export function buildCallSheet(input: CallSheetInput): string {
  const { shoot, location } = input;
  const mapLink = location ? `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}` : null;
  const sections: (string | null)[] = [
    `CALL SHEET v${input.version}: ${input.project ? projectTitle(input.project) : "Shoot"}${input.clientName ? ` for ${input.clientName}` : ""}`,
    `Day ${shoot.dayNumber}, ${formatDate(shoot.date)}`,
    "",
    "TIMES",
    `Crew call: ${shoot.callTime}`,
    line("First shot", shoot.firstShot),
    line("Lunch", shoot.lunch),
    line("Estimated wrap", shoot.wrapTime),
    "",
    "LOCATION",
    location?.name ?? shoot.location,
    location?.address ?? null,
    line("Map", mapLink),
    line("what3words", location?.what3words ? `///${location.what3words.replace(/^\/+/, "")}` : null),
    line("Parking", location?.parking),
    line("Report to", location?.reportTo),
    line("Site contact", location?.contactName ? `${location.contactName}${location.contactPhone ? `, ${location.contactPhone}` : ""}` : null),
    line("Site rules", location?.rules),
    line("Nearest A&E", location?.nearestAe ?? input.nearestAe ?? null),
    "",
    "WEATHER",
    input.forecast
      ? `${input.forecast.summary}, ${input.forecast.tempC}°C, rain ${input.forecast.rainPct}%, wind ${input.forecast.windMph} mph. Sunrise ${input.forecast.sunrise}, sunset ${input.forecast.sunset}, golden hour ${input.forecast.goldenHour}.${shoot.outdoor ? " Outdoor shoot: bring waterproofs and layers." : ""}`
      : "Check the forecast the day before.",
    "",
    "RUNNING ORDER",
    ...(shoot.runningOrder.length ? shoot.runningOrder.map((item) => `${item.time}  ${item.item}${item.props ? ` (props: ${item.props})` : ""}`) : ["To follow."]),
    ...(input.kit?.length ? ["", "KIT", ...input.kit.map((k) => `${k.name}${k.broughtBy ? `: ${k.broughtBy}` : ""}`)] : []),
    "",
    "CREW",
    ...(input.crew.length ? input.crew.map(({ booking, member }) => `${booking.role}: ${member?.name ?? "TBC"}${member?.phone ? `, ${member.phone}` : ""}`) : ["To be confirmed."]),
    line("Producer on the day", input.producer ? `${input.producer.fullName}${input.producer.phone ? `, ${input.producer.phone}` : ""}` : null),
    ...(input.notes ? ["", "NOTES AND SAFETY", input.notes.trim()] : []),
    "",
    "Please confirm you've read this in your jobs on the hub.",
  ];
  return sections.filter((row): row is string => row !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}
