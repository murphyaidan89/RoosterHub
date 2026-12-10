import type { Row, TableName } from "@/lib/db/registry";
import { formatDate } from "@/lib/dates";
import { optionLabel, tierName } from "@/lib/labels";
import { formatMoney } from "@/lib/money";

/**
 * Live deck sections render straight from hub tables, so the deck never
 * drifts from the plan. Every read goes through the viewer's own loader, so a
 * client or crew member only ever sees what their role allows.
 */
type Load = <N extends TableName>(table: N) => Promise<Row<N>[]>;

const bullets = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);

export async function liveDeckContent(load: Load, projectId: string): Promise<Record<string, string>> {
  const [projects, clients, deliverables, shots, locations, shootDays, crewBookings, crew, kitBookings, equipment, financials, reviewRounds, decks, tasks] = await Promise.all([
    load("projects"),
    load("clients"),
    load("deliverables"),
    load("shots"),
    load("locations"),
    load("shootDays"),
    load("crewBookings"),
    load("crew"),
    load("kitBookings"),
    load("equipment"),
    load("projectFinancials"),
    load("reviewRounds"),
    load("decks"),
    load("tasks"),
  ]);
  const project = projects.find((row) => row.id === projectId);
  if (!project) return {};
  const client = clients.find((row) => row.id === project.clientId);
  const location = locations.find((row) => row.id === project.locationId);
  const days = shootDays.filter((row) => row.projectId === projectId).sort((a, b) => a.date.localeCompare(b.date));
  const dels = deliverables.filter((row) => row.projectId === projectId).sort((a, b) => a.due.localeCompare(b.due));
  const projectShots = shots.filter((row) => row.projectId === projectId).sort((a, b) => a.number - b.number);
  const bookings = crewBookings.filter((row) => row.projectId === projectId && row.status === "confirmed" && !row.backup);
  const fin = financials.find((row) => row.projectId === projectId);
  const kit = kitBookings.filter((row) => row.projectId === projectId);
  const deck = decks.find((row) => row.projectId === projectId);
  const nextDay = days.find((row) => row.date >= new Date().toISOString().slice(0, 10)) ?? days[0];

  const brand = client?.brandKit;
  const crewLines = [...new Map(bookings.map((b) => [b.crewId, b])).values()].map((booking) => {
    const member = crew.find((row) => row.id === booking.crewId);
    return `**${booking.role}**: ${member?.name ?? "Crew"}${member?.phone ? `, ${member.phone}` : ""}`;
  });

  return {
    cover: `**${project.name}**\n\n${client?.name ?? ""} · ${optionLabel("template", project.template)}${project.tier ? ` · ${tierName(project.template, project.tier)}` : ""}\n\n${formatDate(project.startDate)} to ${formatDate(project.endDate)}${location ? ` · ${location.name}` : ""}\n\nProduced by Maverick Social.`,
    deliverables: bullets(
      dels.map((row) => `${row.title}: ${row.platform}, ${row.aspect}, ${row.durationSec}s${row.captions ? ", captions" : ""}. Due ${formatDate(row.due)}.`),
      "Deliverables are added as the scope is agreed.",
    ),
    shots: bullets(
      projectShots.map((shot) => `**${shot.number}.** ${shot.description} (${shot.place}, ${shot.timeOfDay}; ${shot.aspects.join(" / ")})${shot.done ? " ✓" : ""}`),
      "The shot list is built in pre-production.",
    ),
    location: location
      ? [
          `**${location.name}**, ${location.address}`,
          location.reportTo ? `**Report to:** ${location.reportTo}` : "",
          location.parking ? `**Parking:** ${location.parking}` : "",
          location.contactName ? `**On-site contact:** ${location.contactName}${location.contactPhone ? `, ${location.contactPhone}` : ""}` : "",
          location.what3words ? `**what3words:** ${location.what3words}` : "",
          location.rules ? `**Rules:** ${location.rules}` : "",
          `[Directions](https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng})`,
        ]
          .filter(Boolean)
          .join("\n\n")
      : "Location to be confirmed.",
    timeline: bullets(
      [
        `Kick-off ${formatDate(project.startDate)}`,
        ...days.map((day) => `Shoot day ${day.dayNumber}: ${formatDate(day.date)}${day.backupDate ? ` (backup ${formatDate(day.backupDate)})` : ""}`),
        ...dels.slice(0, 6).map((row) => `${row.title} due ${formatDate(row.due)}`),
        `Wrap ${formatDate(project.endDate)}`,
      ],
      "",
    ),
    brand: brand
      ? [
          `**Colours:** ${brand.colours.join(", ")}`,
          `**Fonts:** ${brand.fonts.join(", ")}`,
          `**Handles:** ${brand.handles.join(", ")}`,
          `**Do:**\n${bullets(brand.dos, "—")}`,
          `**Don't:**\n${bullets(brand.donts, "—")}`,
        ].join("\n\n")
      : "Brand kit not added yet. Add it on the client record.",
    budget: fin
      ? `**Budget:** ${formatMoney(fin.budget.amountCents, fin.budget.currency)}\n\n**Spent so far:** ${formatMoney(fin.actualCost.amountCents, fin.actualCost.currency)}\n\n**Forecast at wrap:** ${formatMoney(fin.forecastCost.amountCents, fin.forecastCost.currency)}`
      : "Leadership & Ops only.",
    call_sheet: nextDay
      ? `**${formatDate(nextDay.date)}**, call ${nextDay.callTime}${nextDay.firstShot ? `, first shot ${nextDay.firstShot}` : ""}${nextDay.lunch ? `, lunch ${nextDay.lunch}` : ""}${nextDay.wrapTime ? `, wrap ${nextDay.wrapTime}` : ""}.\n\nCall sheet: ${nextDay.callSheet === "sent" ? "sent" : nextDay.callSheet === "draft" ? "in draft" : "not started"}.`
      : "Shoot days are added in production.",
    crew: crewLines.length ? bullets(crewLines, "") : "Crew are confirmed closer to the shoot.",
    kit: bullets(
      [...new Set(kit.map((row) => equipment.find((item) => item.id === row.equipmentId)?.name).filter(Boolean) as string[])],
      "Kit list comes from the kit bookings.",
    ),
    safety: [
      location?.nearestAe ? `**Nearest A&E:** ${location.nearestAe}` : "**Nearest A&E:** check before the day.",
      "Hi-vis on the course and near buggy paths. Drone flights only with the club's sign-off and the pilot's IAA/CAA paperwork on site.",
      "Report any accident or near miss in the hub the same day.",
    ].join("\n\n"),
    post_plan: bullets(
      dels.map((row) => `${row.title}: ${row.aspect}, ${row.durationSec}s, ${row.captions ? "burned-in captions" : "no captions"}; ${optionLabel("editStage", row.editStage).toLowerCase()}`),
      "Post plan follows the deliverables.",
    ) + `\n\n${project.reviewRounds} round${project.reviewRounds === 1 ? "" : "s"} of client review in Frame.io.`,
    approvals: bullets(
      [
        ...(deck?.clientApprovedOn ? [`Deck approved ${formatDate(deck.clientApprovedOn)}`] : []),
        ...reviewRounds
          .filter((row) => row.projectId === projectId && row.decidedOn)
          .map((row) => `${dels.find((d) => d.id === row.deliverableId)?.title ?? "Cut"} round ${row.round}: ${optionLabel("reviewStatus", row.status).toLowerCase()} ${formatDate(row.decidedOn!)}`),
        ...tasks.filter((row) => row.projectId === projectId && row.status === "done" && /approv|sign-off/i.test(row.title)).map((row) => row.title),
      ],
      "No approvals recorded yet.",
    ),
  };
}
