"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { draftDeckSections } from "@/agents/deck/draft";
import { getMapsAdapter } from "@/integrations/maps";
import { getWeatherAdapter } from "@/integrations/weather";
import { agentReady, runAgent } from "@/lib/ai/run";
import { extractJson, generateLive } from "@/lib/ai/router";
import { agentActorFor, currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { findCrewOnWeb } from "@/lib/crew/web-search";
import { buildCallSheet, type CallSheetInput } from "@/lib/production/call-sheet";
import { makeCallSheetPdf } from "@/lib/production/call-sheet-files";
import type { SessionUser } from "@/lib/auth/session";
import type { CallSheet } from "@/lib/db/types";
import type { Actor } from "@/lib/db/store";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { tierName } from "@/lib/labels";
import { projectTitle } from "@/lib/projects/code";

/**
 * Buttons that ask an agent to do something. Each one gathers what the agent
 * needs (scoped to the person asking), runs it through runAgent so the run is
 * logged and costed, and files anything that sends, spends or changes rights
 * in the approval queue.
 */
type Result = { ok: true; message: string; id?: string } | { ok: false; error: string };

const today = () => new Date().toISOString().slice(0, 10);
const dmy = (iso: string) => formatDate(iso);

function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof PermissionError) return { ok: false, error: error.message };
  if (error instanceof z.ZodError) return { ok: false, error: "That didn't look right. Check the fields and try again." };
  return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
}

async function staffActor() {
  const { user, actor } = await currentActor();
  if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can run agents.");
  return { user, actor };
}

function done(message: string, paths: string[], id?: string): Result {
  for (const path of paths) revalidatePath(path, "layout");
  return { ok: true, message, id };
}

/* ------------------------------------------------------------------ */
/* Weather watch                                                       */
/* ------------------------------------------------------------------ */

export async function checkWeather(shootDayId: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const shoot = await store.get(actor.viewer, "shootDays", shootDayId);
    if (!shoot) throw new Error("Shoot day not found.");
    const project = await store.get(actor.viewer, "projects", shoot.projectId);
    const location = shoot.locationId ? await store.get(actor.viewer, "locations", shoot.locationId) : null;
    const place = { name: location?.name ?? shoot.location, lat: location?.lat ?? 53.35, lng: location?.lng ?? -6.26 };
    const forecast = await getWeatherAdapter().forecast(place, shoot.date, today());
    const rainLimit = project?.rainLimitPct ?? 60;
    const windLimit = project?.windLimitMph ?? 25;
    const breached = shoot.outdoor && (forecast.rainPct > rainLimit || forecast.windMph > windLimit);
    const recommendation = !shoot.outdoor
      ? "Indoor shoot: no change needed."
      : breached
        ? shoot.backupDate
          ? `Move to the backup date, ${dmy(shoot.backupDate)}.`
          : "Limits breached and no backup date set. Talk to the client about options."
        : `Go ahead. Golden hour ${forecast.goldenHour}.`;
    const agent = agentActorFor(user, "Weather watch");
    await store.insert(agent, "weatherChecks", {
      shootDayId,
      checkedAt: new Date().toISOString(),
      window: "manual",
      summary: `${forecast.summary}, ${forecast.tempC}°C`,
      rainPct: forecast.rainPct,
      windMph: forecast.windMph,
      breached,
      recommendation,
      action: breached && shoot.backupDate ? "alerted" : "none",
    });
    await store.update(agent, "shootDays", shootDayId, { weatherRisk: breached ? "poor" : forecast.rainPct > rainLimit * 0.7 ? "watch" : "clear" });

    const run = await runAgent("weather", actor, {
      trigger: "manual",
      inputRef: `shootDays/${shootDayId}`,
      prompt: `Shoot at ${place.name} on ${shoot.date}. Forecast: ${forecast.summary}, rain ${forecast.rainPct}%, wind ${forecast.windMph} mph. Limits: rain ${rainLimit}%, wind ${windLimit} mph.`,
      draft: () => {
        const summary = `${place.name} ${dmy(shoot.date)}: rain ${forecast.rainPct}% (limit ${rainLimit}%), wind ${forecast.windMph} mph (limit ${windLimit}). ${recommendation}`;
        if (!breached || !shoot.backupDate) return { summary };
        const message = `Hi all,\n\nThe forecast for ${place.name} on ${dmy(shoot.date)} has turned: ${forecast.summary.toLowerCase()}, around ${forecast.rainPct}% chance of rain and winds of ${forecast.windMph} mph. That's past the limits we agreed for this shoot, so we're moving to the backup date, ${dmy(shoot.backupDate)}.\n\nSame call time (${shoot.callTime}) and the same plan. An updated call sheet follows.\n\nThanks for your flexibility.`;
        return {
          summary,
          text: message,
          approval: {
            kind: "move_shoot",
            title: `Move ${place.name} to ${dmy(shoot.backupDate)}`,
            summary: `Forecast breaches the limits (rain ${forecast.rainPct}% vs ${rainLimit}%, wind ${forecast.windMph} vs ${windLimit} mph). Approving moves the shoot, confirms backup holds, releases the original ones and sends this message.`,
            payload: { shootDayId, newDate: shoot.backupDate, message, subject: `Shoot moved: ${place.name}` },
            recordTable: "shootDays",
            recordId: shootDayId,
            projectId: shoot.projectId,
          },
        };
      },
    });
    if (!run.ok) return run;
    return done(run.approvalId ? "Limits breached. A move to the backup date is waiting in Approvals." : "Forecast checked and logged.", ["/production", "/approvals"]);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Call sheets                                                         */
/* ------------------------------------------------------------------ */

async function callSheetContext(actor: Actor, shootDayId: string) {
  const store = getStore();
  const shoot = await store.get(actor.viewer, "shootDays", shootDayId);
  if (!shoot) throw new Error("Shoot day not found.");
  const [project, location, allBookings, crew, profiles, kitBookings, equipment] = await Promise.all([
    store.get(actor.viewer, "projects", shoot.projectId),
    shoot.locationId ? store.get(actor.viewer, "locations", shoot.locationId) : Promise.resolve(null),
    store.list(actor.viewer, "crewBookings"),
    store.list(actor.viewer, "crew"),
    store.systemList("profiles"),
    store.list(actor.viewer, "kitBookings"),
    store.list(actor.viewer, "equipment"),
  ]);
  const client = project ? await store.get(actor.viewer, "clients", project.clientId) : null;
  const bookings = allBookings.filter((row) => row.shootDayId === shootDayId && row.status === "confirmed" && !row.backup);
  const kit = kitBookings
    .filter((row) => row.shootDayId === shootDayId)
    .map((row) => {
      const item = equipment.find((e) => e.id === row.equipmentId);
      return { name: item?.name ?? "Kit", category: item?.category ?? "", broughtBy: row.broughtBy };
    });
  const place = { name: location?.name ?? shoot.location, lat: location?.lat ?? 53.35, lng: location?.lng ?? -6.26 };
  const forecast = await getWeatherAdapter().forecast(place, shoot.date, today());
  const producer = profiles.find((row) => row.id === project?.producerId) ?? null;
  const input = (version: number, notes: string | null, nearestAe: string | null): CallSheetInput => ({
    version,
    kit,
    project,
    clientName: client?.name ?? null,
    shoot,
    location,
    crew: bookings.map((booking) => ({ booking, member: crew.find((row) => row.id === booking.crewId) ?? null })),
    producer,
    forecast,
    notes,
    nearestAe,
  });
  return { shoot, project, location, bookings, forecast, input };
}

/** Makes the PDF without letting a storage or Google hiccup undo the draft. */
async function pdfFor(user: SessionUser, actor: Actor, sheet: CallSheet, input: CallSheetInput, plainSheet: string, model: string | undefined, aiNotes: boolean): Promise<string> {
  try {
    return (await makeCallSheetPdf({ user, actor, sheet, input, plainSheet, model, aiNotes })).message;
  } catch (error) {
    console.error("Call sheet PDF failed", error);
    return `The PDF wasn't made (${error instanceof Error ? error.message : "unknown problem"}). Try "Make PDF" again.`;
  }
}

export async function draftCallSheet(shootDayId: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const ready = await agentReady("call-sheet");
    if (!ready.ok) return ready;
    const { shoot, project, location, bookings, forecast, input } = await callSheetContext(actor, shootDayId);
    // Live: Grok writes the safety notes and finds the nearest A&E on the web.
    const live = await generateLive({
      model: ready.model,
      system: ready.system,
      webSearch: !location?.nearestAe,
      maxOutputTokens: 1200,
      prompt: `Shoot at ${location?.name ?? shoot.location}${location?.address ? `, ${location.address}` : ""} on ${shoot.date}, ${shoot.outdoor ? "outdoors" : "indoors"}. Forecast: ${forecast.summary}, rain ${forecast.rainPct}%, wind ${forecast.windMph} mph, sunset ${forecast.sunset}.
Running order: ${shoot.runningOrder.map((item) => `${item.time} ${item.item}`).join("; ") || "not set"}.
Crew roles: ${bookings.map((row) => row.role).join(", ") || "not confirmed yet"}.
Site rules: ${location?.rules ?? "none given"}.

Reply with JSON only: {"nearestAe": "${location?.nearestAe ? "leave null" : "name and address of the nearest hospital emergency department (A&E) to the location, from the web"}", "notes": "4 to 7 short bullet lines (each starting with '- ') of practical safety and on-the-day notes for the crew: weather and kit, drones if any, working around golfers or guests, light, travel. No rates, budgets or internal notes."}`,
    });
    const parsed = live ? (extractJson(live.text) as { notes?: unknown; nearestAe?: unknown } | null) : null;
    const aiNotes = typeof parsed?.notes === "string" && parsed.notes.trim() ? `${parsed.notes.trim()}\n(Notes drafted with AI and checked by the producer.)` : null;
    const nearestAe = typeof parsed?.nearestAe === "string" && parsed.nearestAe.trim() && !/^(null|leave null)$/i.test(parsed.nearestAe.trim()) ? parsed.nearestAe.trim() : null;
    const fallbackNotes = [
      shoot.outdoor ? "- Outdoor day: waterproofs, warm layers and sun cream. Keep kit covered between set-ups." : "- Indoor day: keep cables taped down and walkways clear.",
      forecast.windMph > 18 ? `- Wind around ${forecast.windMph} mph: sandbag stands; drone flights only within the pilot's limits.` : null,
      "- Stay clear of play and guests; follow the site contact's directions.",
      `- Golden hour ${forecast.goldenHour}: be set up 20 minutes before.`,
      "- Report any accident or near miss to the producer straight away.",
    ]
      .filter(Boolean)
      .join("\n");

    const sheets = (await store.list(actor.viewer, "callSheets")).filter((row) => row.shootDayId === shootDayId);
    const latest = sheets.sort((a, b) => b.version - a.version)[0];
    const version = !latest ? 1 : latest.status === "sent" ? latest.version + 1 : latest.version;
    const sheetInput = input(version, aiNotes ?? fallbackNotes, nearestAe);
    const body = buildCallSheet(sheetInput);
    const sheet = !latest || latest.status === "sent"
      ? await store.insert(actor, "callSheets", { shootDayId, projectId: shoot.projectId, version, status: "draft", sentAt: null, recipients: 0, notes: body })
      : await store.update(actor, "callSheets", latest.id, { notes: body });
    if (shoot.callSheet === "not_started") await store.update(actor, "shootDays", shootDayId, { callSheet: "draft" });
    const sheetId = sheet.id;
    const run = await runAgent("call-sheet", actor, {
      trigger: "manual",
      inputRef: `callSheets/${sheetId}`,
      prompt: `Call sheet for ${shoot.location} on ${shoot.date}, call ${shoot.callTime}.`,
      precomputed: live ? { text: body, tokens: live.tokens } : null,
      draft: () => ({
        summary: `Call sheet v${version} for ${shoot.location} on ${dmy(shoot.date)}, ${bookings.length} crew.`,
        text: body,
        approval: {
          kind: "call_sheet",
          title: `Send call sheet v${version}: ${shoot.location}, ${dmy(shoot.date)}`,
          summary: `Call ${shoot.callTime}, ${shoot.runningOrder.length} items in the running order, ${bookings.length} confirmed crew. Approving emails it (with the PDF) to the crew, or saves it in your Gmail drafts, and starts tracking confirmations.`,
          payload: { callSheetId: sheetId, subject: `Call sheet v${version}: ${project ? projectTitle(project) : shoot.location}, ${dmy(shoot.date)}` },
          recordTable: "callSheets",
          recordId: sheetId,
          projectId: shoot.projectId,
        },
      }),
    });
    if (!run.ok) return run;
    const pdf = await pdfFor(user, actor, sheet, sheetInput, body, ready.model, Boolean(aiNotes));
    return done(`Call sheet built. ${pdf} Check it, then send it from Approvals.`, ["/production", "/approvals", `/projects/${shoot.projectId}`]);
  } catch (error) {
    return fail(error);
  }
}

/** Makes the call sheet PDF again (after a template change), from the latest draft. */
export async function remakeCallSheetPdf(shootDayId: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const sheet = (await store.list(actor.viewer, "callSheets")).filter((row) => row.shootDayId === shootDayId).sort((a, b) => b.version - a.version)[0];
    if (!sheet?.notes?.startsWith("CALL SHEET")) return { ok: false, error: "Draft the call sheet first." };
    const { input, shoot } = await callSheetContext(actor, shootDayId);
    const notesAt = sheet.notes.indexOf("\nNOTES AND SAFETY\n");
    const notes = notesAt >= 0 ? sheet.notes.slice(notesAt + 18).replace(/\n+Please confirm[\s\S]*$/, "").trim() : null;
    const nearestAe = sheet.notes.match(/^Nearest A&E: (.+)$/m)?.[1] ?? null;
    const ready = await agentReady("call-sheet");
    const model = ready.ok ? ready.model : undefined;
    const message = (await makeCallSheetPdf({ user, actor, sheet, input: input(sheet.version, notes, nearestAe), plainSheet: sheet.notes, model, aiNotes: Boolean(notes?.includes("drafted with AI")) })).message;
    return done(message, ["/production", `/projects/${shoot.projectId}`]);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Crew finder                                                         */
/* ------------------------------------------------------------------ */

const searchSchema = z.object({
  projectId: z.string().nullable(),
  centreName: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
  radiusMiles: z.number().int().min(5).max(400),
  roles: z.array(z.string().min(1)).min(1),
  dates: z.array(z.string()).default([]),
});

export async function runCrewSearch(input: z.input<typeof searchSchema>): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const data = searchSchema.parse(input);
    const store = getStore();
    const maps = getMapsAdapter();
    const [crew, availability, bookings] = await Promise.all([
      store.list(actor.viewer, "crew"),
      store.list(actor.viewer, "crewAvailability"),
      store.list(actor.viewer, "crewBookings"),
    ]);
    const search = await store.insert(actor, "crewSearches", {
      ...data,
      runBy: user.id,
      status: "running",
      summary: null,
      agentRunId: null,
    });

    const lower = (text: string) => text.toLowerCase();
    const ready = await agentReady("crew-finder");
    if (!ready.ok) return ready;
    const web = await findCrewOnWeb({
      roles: data.roles,
      centreName: data.centreName,
      centre: data,
      radiusMiles: data.radiusMiles,
      exclude: crew.map((member) => member.name),
      maps,
      system: ready.system,
      model: ready.model,
    });
    type Draft = Omit<Parameters<typeof store.insert<"crewSearchResults">>[2], "searchId" | "rank">;
    const results: Draft[] = [];
    for (const role of data.roles) {
      const fromDb = crew
        .filter((member) => member.roles.some((r) => lower(r).includes(lower(role)) || lower(role).includes(lower(r))) || lower(member.role).includes(lower(role)))
        .map((member) => {
          const miles = Math.round(maps.miles(data, member) * 10) / 10;
          const busy = data.dates.some((date) => availability.some((a) => a.crewId === member.id && a.date === date && a.status === "unavailable"));
          const booked = bookings.some((b) => b.crewId === member.id && b.status === "confirmed" && !b.backup);
          const pencilled = bookings.some((b) => b.crewId === member.id && b.status === "pencil");
          const flags = [
            ...(miles > data.radiusMiles ? ["Outside radius"] : []),
            ...(member.docsStatus !== "complete" ? ["Docs to check"] : []),
            ...(!member.showreelUrl ? ["No showreel"] : []),
          ];
          return {
            crewId: member.id,
            name: member.name,
            role,
            baseTown: member.baseTown,
            distanceMiles: miles,
            inDatabase: true,
            availability: (busy ? "booked" : pencilled ? "pencilled" : booked ? "pencilled" : "free") as "free" | "pencilled" | "booked",
            email: member.email,
            phone: member.phone,
            portfolioUrl: member.showreelUrl,
            experience: member.experience.join(", ") || "General",
            workedWithUs: member.source !== "web",
            sourceUrl: "Crew database",
            note: null,
            flags,
            action: "none" as const,
          };
        })
        .filter((row) => row.distanceMiles <= data.radiusMiles * 1.25)
        .sort((a, b) => (a.availability === "free" ? 0 : 1) - (b.availability === "free" ? 0 : 1) || a.distanceMiles - b.distanceMiles)
        .slice(0, 5);
      const fromWeb = web.candidates
        .filter((person) => lower(person.role).includes(lower(role)) || lower(role).includes(lower(person.role)))
        .filter((person) => !crew.some((member) => member.name === person.name))
        .map((person) => {
          const located = Number.isFinite(person.lat) && Number.isFinite(person.lng);
          const miles = located ? Math.round(maps.miles(data, person) * 10) / 10 : 0;
          return {
            crewId: null,
            name: person.name,
            role,
            baseTown: person.town,
            distanceMiles: miles,
            inDatabase: false,
            availability: "unknown" as const,
            email: person.email,
            phone: person.phone,
            portfolioUrl: person.url,
            experience: person.experience,
            workedWithUs: false,
            sourceUrl: person.url,
            note: "Found on the web. Check their work before contacting them.",
            flags: [...(miles > data.radiusMiles ? ["Outside radius"] : []), ...(!located ? ["Distance unknown"] : []), "Unverified contact"],
            action: "none" as const,
          };
        })
        .filter((row) => row.distanceMiles <= data.radiusMiles * 1.5);
      results.push(...fromDb, ...fromWeb);
    }
    const byRole = new Map<string, number>();
    for (const row of results) {
      const rank = (byRole.get(row.role) ?? 0) + 1;
      byRole.set(row.role, rank);
      await store.insert(actor, "crewSearchResults", { ...row, searchId: search.id, rank, note: row.note ?? (rank === 1 && row.inDatabase ? "Top pick: closest available match." : null) });
    }
    const dbCount = results.filter((row) => row.inDatabase).length;
    const summary = `${results.length} matches across ${data.roles.length} role${data.roles.length === 1 ? "" : "s"}: ${dbCount} from the crew database, ${results.length - dbCount} from ${web.live ? "a live web search" : "the built-in web examples"}.`;
    const run = await runAgent("crew-finder", actor, {
      trigger: "manual",
      inputRef: `crewSearches/${search.id}`,
      prompt: `Find ${data.roles.join(", ")} within ${data.radiusMiles} miles of ${data.centreName}.`,
      draft: () => ({ summary }),
      precomputed: web.live ? { text: summary, tokens: web.tokens } : null,
    });
    await store.update(actor, "crewSearches", search.id, { status: "complete", summary, agentRunId: run.ok ? run.runId : null });
    return done(summary, ["/crew", "/projects"], search.id);
  } catch (error) {
    return fail(error);
  }
}

export async function actOnSearchResult(resultId: string, action: "added" | "pencilled" | "emailed", shootDayId?: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const result = await store.get(actor.viewer, "crewSearchResults", resultId);
    if (!result) throw new Error("Result not found.");
    const search = await store.get(actor.viewer, "crewSearches", result.searchId);
    if (action === "added") {
      if (result.crewId) return { ok: true, message: `${result.name} is already in the crew database.` };
      const created = await store.insert(actor, "crew", {
        userId: null,
        name: result.name,
        role: result.role,
        roles: [result.role],
        baseTown: result.baseTown,
        lat: search?.lat ?? 53.35,
        lng: search?.lng ?? -6.26,
        travelRadiusMiles: 60,
        email: result.email,
        phone: result.phone,
        kit: [],
        showreelUrl: result.portfolioUrl,
        rating: null,
        docsStatus: "missing",
        experience: result.experience.split(/,\s*/).slice(0, 3),
        source: "web",
        gdprConsent: false,
        accessExpires: null,
      });
      await store.update(actor, "crewSearchResults", resultId, { crewId: created.id, inDatabase: true, action: "added" });
      return done(`${result.name} added to the crew database. Ask for their consent and documents before booking.`, ["/crew", "/projects"]);
    }
    if (action === "pencilled") {
      if (!result.crewId) throw new Error("Add them to the crew database first.");
      const days = (await store.list(actor.viewer, "shootDays")).filter((row) => (shootDayId ? row.id === shootDayId : row.projectId === search?.projectId) && row.date >= today());
      if (!days.length) throw new Error("No upcoming shoot days on this project to pencil them in for.");
      const hold = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
      for (const day of days) {
        await store.insert(actor, "crewBookings", { crewId: result.crewId, shootDayId: day.id, projectId: day.projectId, role: result.role, status: "pencil", holdExpires: hold, backup: false });
      }
      await store.update(actor, "crewSearchResults", resultId, { action: "pencilled" });
      return done(`${result.name} pencilled in for ${days.length} day${days.length === 1 ? "" : "s"}, held until ${dmy(hold)}.`, ["/crew", "/projects", "/production"]);
    }
    const project = search?.projectId ? await store.get(actor.viewer, "projects", search.projectId) : null;
    const message = `Hi ${result.name.split(" ")[0]},\n\nWe're putting a crew together for a ${project ? project.name.split(" · ")[0] : "shoot"} near ${search?.centreName ?? "you"}${search?.dates.length ? ` on ${search.dates.map(dmy).join(", ")}` : ""} and we're looking for a ${result.role.toLowerCase()}. Your work caught our eye. Would you be free and interested?\n\nIf so, send over your day rate and a link to recent work and we'll come back to you quickly.\n\nThanks,\n${user.fullName}\nMaverick Social`;
    const run = await runAgent("crew-finder", actor, {
      trigger: "manual",
      inputRef: `crewSearchResults/${resultId}`,
      prompt: `Draft a first-contact email to ${result.name}, ${result.role}.`,
      draft: () => ({
        summary: `Drafted an availability email to ${result.name}.`,
        text: message,
        approval: {
          kind: "crew_email",
          title: `Email ${result.name} about availability`,
          summary: `${result.role}, ${result.baseTown} (${result.distanceMiles} miles).`,
          payload: { to: result.email ?? result.sourceUrl, subject: "Availability for a shoot", message },
          recordTable: "crewSearchResults",
          recordId: resultId,
          projectId: search?.projectId ?? null,
        },
      }),
    });
    if (!run.ok) return run;
    await store.update(actor, "crewSearchResults", resultId, { action: "emailed" });
    return done("Email drafted. It's waiting in Approvals.", ["/crew", "/projects", "/approvals"]);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Review feedback → tasks                                             */
/* ------------------------------------------------------------------ */

export async function draftReviewTasks(roundId: string): Promise<Result> {
  try {
    const { actor } = await staffActor();
    const store = getStore();
    const round = await store.get(actor.viewer, "reviewRounds", roundId);
    if (!round) throw new Error("Review round not found.");
    const deliverable = await store.get(actor.viewer, "deliverables", round.deliverableId);
    const comments = (await store.list(actor.viewer, "reviewComments")).filter((row) => row.roundId === roundId && !row.resolved && !row.taskId);
    if (!comments.length) return { ok: true, message: "No open comments to turn into tasks." };
    const ready = await agentReady("review-feedback");
    if (!ready.ok) return ready;
    const builtIn = comments.map((comment) => {
      const body = comment.body.replace(/\s+/g, " ").trim().replace(/[.!]$/, "");
      const verb = /^(can|could|please|maybe|i think|we|it)/i.test(body) ? `Address: ${body}` : body.charAt(0).toUpperCase() + body.slice(1);
      return `${comment.timecode} ${verb} (${deliverable?.title ?? "cut"})`;
    });
    // Live: Grok turns each client comment into a clear editor instruction.
    const live = await generateLive({
      model: ready.model,
      system: ready.system,
      maxOutputTokens: 1500,
      prompt: `Client comments on "${deliverable?.title ?? "the cut"}", review round ${round.round}:\n${comments.map((c, i) => `${i + 1}. [${c.timecode}] ${c.author}: ${c.body}`).join("\n")}\n\nTurn each into one short, specific editor task starting with a verb and the timecode, e.g. "00:12 Trim the opening wide by a second". Merge duplicates. Reply with a JSON array of strings only.`,
    });
    const fromModel = live ? extractJson(live.text) : null;
    const tasks = Array.isArray(fromModel) && fromModel.length && fromModel.every((row) => typeof row === "string")
      ? (fromModel as string[]).slice(0, 30).map((task) => `${task.trim()} (${deliverable?.title ?? "cut"})`)
      : builtIn;
    const run = await runAgent("review-feedback", actor, {
      precomputed: live && tasks !== builtIn ? { text: tasks.join("\n"), tokens: live.tokens } : null,
      trigger: "manual",
      inputRef: `reviewRounds/${roundId}`,
      prompt: `Turn ${comments.length} client comments into editor tasks.`,
      draft: () => ({
        summary: `${tasks.length} editor tasks from round ${round.round} on ${deliverable?.title ?? "the cut"}.`,
        approval: {
          kind: "review_tasks",
          title: `Create ${tasks.length} editor tasks from round ${round.round}`,
          summary: `${deliverable?.title ?? "Deliverable"}: client comments turned into tasks for the editor.`,
          payload: { roundId, tasks, assigneeId: deliverable?.editorId ?? null },
          recordTable: "reviewRounds",
          recordId: roundId,
          projectId: round.projectId,
        },
      }),
    });
    if (!run.ok) return run;
    return done("Tasks drafted. Approve them in Approvals and they land on the editor's list.", ["/reviews", "/approvals", "/post"]);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Estimates                                                           */
/* ------------------------------------------------------------------ */

export async function draftEstimate(leadId: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    if (user.role !== "leadership") throw new PermissionError("Estimates are for Leadership & Ops.");
    const store = getStore();
    const lead = await store.get(actor.viewer, "leads", leadId);
    if (!lead) throw new Error("Lead not found.");
    const [packages, rateCard, estimates, clients] = await Promise.all([
      store.list(actor.viewer, "packages"),
      store.list(actor.viewer, "rateCard"),
      store.list(actor.viewer, "estimates"),
      store.list(actor.viewer, "clients"),
    ]);
    const template = (lead.template ?? "golf") as "golf" | "sports_event" | "hospitality" | "other";
    const tier = (lead.tier ?? "eagle") as "birdie" | "eagle" | "albatross";
    const pack = packages.find((row) => row.template === template && row.tier === tier) ?? packages.find((row) => row.tier === tier) ?? packages[0];
    const client = clients.find((row) => row.id === lead.clientId);
    const currency = client?.currency ?? lead.value.currency;
    const card = (match: RegExp) => rateCard.find((row) => row.active && match.test(row.item));
    const lines: { item: ReturnType<typeof card>; qty: number; description?: string }[] = [
      { item: card(/director/i), qty: pack?.shootDays ?? 2 },
      { item: card(/camera operator|DP|director of photography/i), qty: pack?.shootDays ?? 2 },
      { item: card(/drone/i), qty: Math.max(1, (pack?.shootDays ?? 2) - 1) },
      { item: card(/sound/i), qty: 1 },
      { item: card(/camera package|cinema/i), qty: pack?.shootDays ?? 2 },
      { item: card(/edit/i), qty: (pack?.shootDays ?? 2) * 2 },
      { item: card(/grade/i), qty: 1 },
      { item: card(/music/i), qty: 1 },
      { item: card(/mileage|travel/i), qty: 300 },
    ];
    const used = lines.filter((line): line is { item: NonNullable<typeof line.item>; qty: number } => Boolean(line.item));
    const subtotal = used.reduce((sum, line) => sum + line.item.sell.amountCents * line.qty, 0);
    const vat = 23;
    const number = `EST-${String(1040 + estimates.length + 1)}`;
    const estimate = await store.insert(agentActorFor(user, "Estimate builder"), "estimates", {
      number,
      leadId,
      projectId: lead.projectId,
      clientId: lead.clientId ?? client?.id ?? clients[0].id,
      title: `${lead.company}: ${pack ? `${pack.name}` : "Production"}`,
      version: 1,
      status: "draft",
      currency,
      markupPct: 0,
      vatRatePct: vat,
      shootDates: lead.expectedStart ? [lead.expectedStart] : [],
      subtotal: { amountCents: subtotal, currency },
      total: { amountCents: Math.round(subtotal * (1 + vat / 100)), currency },
      summaryLines: used.map((line) => ({ description: line.item.item, quantity: line.qty, unit: line.item.unit, total: { amountCents: line.item.sell.amountCents * line.qty, currency } })),
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      sentOn: null,
      approvedOn: null,
      capacity: null,
    });
    for (const line of used) {
      await store.insert(actor, "estimateLines", {
        estimateId: estimate.id,
        rateCardId: line.item.id,
        category: line.item.category,
        description: line.item.item,
        quantity: line.qty,
        unit: line.item.unit,
        unitCost: { amountCents: line.item.cost.amountCents, currency },
        unitSell: { amountCents: line.item.sell.amountCents, currency },
        actualQuantity: null,
      });
    }
    const contact = (await store.list(actor.viewer, "contacts")).find((row) => row.clientId === lead.clientId && row.email);
    const message = `Hi ${contact?.name.split(" ")[0] ?? "there"},\n\nThanks for the brief. Attached is our estimate ${number} for ${pack?.name ?? "the project"} (${tierName(template, tier) ?? tier}), ${formatMoney(Math.round(subtotal * (1 + vat / 100)), currency)} including VAT. It covers ${pack?.shootDays ?? 2} shoot days, edit, grade and music licensing, with ${pack?.reviewRounds ?? 2} rounds of review.\n\nYou can approve it in your portal or reply here with any questions.\n\nBest,\n${user.fullName}`;
    const run = await runAgent("estimate", actor, {
      trigger: "manual",
      inputRef: `estimates/${estimate.id}`,
      prompt: `Estimate for ${lead.company} from the ${pack?.name} package.`,
      draft: () => ({
        summary: `${number}: ${used.length} lines from the rate card, ${formatMoney(subtotal, currency)} before VAT.`,
        text: message,
        approval: {
          kind: "estimate",
          title: `Send estimate ${number} to ${lead.company}`,
          summary: `${used.length} lines from the ${pack?.name ?? ""} package, ${formatMoney(subtotal, currency)} + VAT. Check the lines before approving.`,
          payload: { estimateId: estimate.id, to: contact?.email ?? "", subject: `Estimate ${number}`, message },
          recordTable: "estimates",
          recordId: estimate.id,
          projectId: lead.projectId,
          audience: "leadership",
        },
      }),
    });
    if (!run.ok) return run;
    await store.update(actor, "leads", leadId, { stage: "brief_received" });
    return done(`Estimate ${number} drafted from the rate card. Review the lines, then approve sending it.`, ["/sales", "/approvals"], estimate.id);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Deck                                                                */
/* ------------------------------------------------------------------ */

export async function draftDeck(projectId: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const project = await store.get(actor.viewer, "projects", projectId);
    if (!project) throw new Error("Project not found.");
    const [client, decks, sections, briefs, location] = await Promise.all([
      store.get(actor.viewer, "clients", project.clientId),
      store.list(actor.viewer, "decks"),
      store.list(actor.viewer, "deckSections"),
      store.list(actor.viewer, "briefs"),
      project.locationId ? store.get(actor.viewer, "locations", project.locationId) : Promise.resolve(null),
    ]);
    const deck = decks.find((row) => row.projectId === projectId);
    if (!deck) throw new Error("This project has no deck yet.");
    const brief = briefs.find((row) => row.projectId === projectId);
    const drafted = draftDeckSections({
      projectName: project.name,
      clientName: client?.name ?? "",
      template: project.template,
      tierLabel: tierName(project.template, project.tier),
      place: location?.name ?? "",
      objective: brief?.objective ?? "",
      keyMessages: brief?.keyMessages ?? "",
      audience: brief?.audience ?? "",
      mustHaves: brief?.mustHaves ?? "",
      toneWords: brief?.toneWords ?? [],
      platforms: brief?.platforms ?? [],
    });
    const agent = agentActorFor(user, "Deck builder");
    const ready = await agentReady("deck");
    if (!ready.ok) return ready;
    const targets = sections.filter((row) => row.deckId === deck.id && row.source === "ai" && row.status === "ai_draft");
    // Live: Grok rewrites each AI section from the brief, using the built-in draft as the structure.
    const live = targets.length
      ? await generateLive({
          model: ready.model,
          system: ready.system,
          maxOutputTokens: 6000,
          prompt: `Project: ${project.name} for ${client?.name ?? "the client"} (${tierName(project.template, project.tier) ?? project.template}) at ${location?.name ?? "their venue"}.
Brief: objective "${brief?.objective ?? ""}"; key messages "${brief?.keyMessages ?? ""}"; audience "${brief?.audience ?? ""}"; must-haves "${brief?.mustHaves ?? ""}"; tone ${brief?.toneWords?.join(", ") || "calm, premium"}; platforms ${brief?.platforms?.join(", ") || "Instagram, TikTok, YouTube"}.

Rewrite these deck sections so they are specific to this client and brief. Keep the same markdown style (bold lead-ins, short bullets), Irish/UK English, no prices or budgets. Reply with JSON only, keys exactly as given:
${JSON.stringify(Object.fromEntries(targets.map((row) => [row.kind, drafted[row.kind] ?? ""])))}`,
        })
      : null;
    const liveSections = live ? (extractJson(live.text) as Record<string, unknown> | null) : null;
    let count = 0;
    for (const section of targets) {
      const fromModel = liveSections?.[section.kind];
      const content = typeof fromModel === "string" && fromModel.trim().length > 40 ? fromModel.trim() : drafted[section.kind];
      if (!content) continue;
      await store.update(agent, "deckSections", section.id, { content });
      count += 1;
    }
    const run = await runAgent("deck", actor, {
      trigger: "manual",
      inputRef: `decks/${deck.id}`,
      prompt: `Redraft the AI sections of the ${project.name} deck.`,
      precomputed: live && liveSections ? { text: `Redrafted ${count} sections`, tokens: live.tokens } : null,
      draft: () => ({ summary: `Redrafted ${count} AI sections of the ${project.name} deck from the brief.` }),
    });
    if (!run.ok) return run;
    return done(`${count} AI sections redrafted from the brief. They stay marked as AI drafts until someone edits them.`, [`/projects/${projectId}`]);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Invoices, email                                                     */
/* ------------------------------------------------------------------ */

export async function chaseInvoice(invoiceId: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const invoice = await store.get(actor.viewer, "invoices", invoiceId);
    if (!invoice) throw new Error("Invoice not found.");
    const client = await store.get(actor.viewer, "clients", invoice.clientId);
    const contact = (await store.list(actor.viewer, "contacts")).find((row) => row.clientId === invoice.clientId && row.kind === "client") ??
      (await store.list(actor.viewer, "contacts")).find((row) => row.clientId === invoice.clientId);
    const days = Math.max(0, Math.round((Date.now() - Date.parse(invoice.due)) / 86400000));
    const firm = Boolean(invoice.lastReminderOn);
    const message = `Hi ${contact?.name.split(" ")[0] ?? "there"},\n\n${firm ? "Following up on my earlier note: " : "A quick reminder that "}invoice ${invoice.number} for ${formatMoney(invoice.amount.amountCents, invoice.amount.currency)} was due on ${dmy(invoice.due)}${days ? ` (${days} days ago)` : ""}. ${firm ? "Could you let me know when we can expect payment?" : "If it's already on its way, thank you and please ignore this."}\n\nBank details are on the invoice. Happy to resend it if that helps.\n\nThanks,\n${user.fullName}\nMaverick Social`;
    const run = await runAgent("invoice-chaser", actor, {
      trigger: "manual",
      inputRef: `invoices/${invoiceId}`,
      prompt: `Payment reminder for ${invoice.number}, ${days} days overdue.`,
      draft: () => ({
        summary: `Drafted a ${firm ? "second" : "first"} reminder for ${invoice.number}.`,
        text: message,
        approval: {
          kind: "invoice_reminder",
          title: `Chase ${invoice.number} (${client?.name ?? "client"})`,
          summary: `${formatMoney(invoice.amount.amountCents, invoice.amount.currency)}, due ${dmy(invoice.due)}. ${firm ? "Second" : "First"} reminder.`,
          payload: { invoiceId, to: contact?.email ?? "", subject: `Invoice ${invoice.number}`, message },
          recordTable: "invoices",
          recordId: invoiceId,
          projectId: invoice.projectId,
          audience: "leadership",
        },
      }),
    });
    if (!run.ok) return run;
    return done("Reminder drafted. It's waiting in Approvals.", ["/finance", "/approvals"]);
  } catch (error) {
    return fail(error);
  }
}

export async function draftEmailReply(threadId: string, text?: string): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const thread = await store.get(actor.viewer, "emailThreads", threadId);
    if (!thread) throw new Error("Email not found.");
    const message = (text ?? thread.draftReply ?? `Hi ${thread.fromName.split(" ")[0]},\n\nThanks for this. I'll come back to you shortly.\n\n${user.fullName}`).trim();
    const run = await runAgent("email", actor, {
      trigger: "manual",
      inputRef: `emailThreads/${threadId}`,
      prompt: `Reply to "${thread.subject}" from ${thread.fromName}.`,
      draft: () => ({
        summary: `Reply to ${thread.fromName}: ${thread.subject}.`,
        text: message,
        approval: {
          kind: "email",
          title: `Reply to ${thread.fromName}: ${thread.subject}`,
          summary: thread.summary ?? thread.snippet,
          payload: { to: thread.fromEmail, subject: `Re: ${thread.subject}`, message },
          recordTable: "emailThreads",
          recordId: threadId,
          projectId: thread.projectId,
        },
      }),
    });
    if (!run.ok) return run;
    await store.update(actor, "emailThreads", threadId, { draftReply: message });
    return done("Reply queued in Approvals. It sends when you approve it.", ["/inbox", "/approvals"]);
  } catch (error) {
    return fail(error);
  }
}

export async function convertEmail(threadId: string, to: "task" | "lead"): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const store = getStore();
    const thread = await store.get(actor.viewer, "emailThreads", threadId);
    if (!thread) throw new Error("Email not found.");
    if (to === "task") {
      if (!thread.projectId) throw new Error("Link this email to a project first.");
      await store.insert(actor, "tasks", {
        title: `Follow up: ${thread.subject}`,
        projectId: thread.projectId,
        phase: "pre_production",
        assigneeId: user.id,
        start: today(),
        due: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        status: "todo",
        priority: "normal",
        parentId: null,
        dependsOn: null,
        notes: `From ${thread.fromName}: ${thread.summary ?? thread.snippet}`,
        lastConfirmedAt: null,
        snoozedUntil: null,
        mondayId: null,
      });
    } else {
      if (user.role !== "leadership") throw new PermissionError("Leads are for Leadership & Ops.");
      await store.insert(actor, "leads", {
        name: thread.subject,
        clientId: thread.clientId,
        company: thread.fromEmail.split("@")[1]?.split(".")[0]?.replace(/^\w/, (c) => c.toUpperCase()) ?? thread.fromName,
        stage: "new",
        value: { amountCents: 0, currency: "EUR" },
        probability: 20,
        source: "Email",
        expectedStart: null,
        ownerId: user.id,
        template: null,
        tier: null,
        brief: thread.body.slice(0, 600),
        projectId: null,
      });
    }
    await store.update(actor, "emailThreads", threadId, { status: "archived", needsReply: false });
    return done(to === "task" ? "Task created on the project." : "Lead added to the pipeline.", ["/inbox", "/projects", "/sales"]);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Digest and Ask the Hub                                              */
/* ------------------------------------------------------------------ */

export async function askHub(question: string): Promise<{ ok: true; answer: string; sources: { label: string; href: string }[]; mock: boolean } | { ok: false; error: string }> {
  try {
    const { user, actor } = await currentActor();
    const q = z.string().trim().min(2).max(500).parse(question);
    const { answerQuestion } = await import("@/lib/ai/ask");
    const answer = await answerQuestion(actor, q);
    const run = await runAgent("ask-hub", actor, {
      trigger: "manual",
      inputRef: null,
      prompt: `Question from ${user.fullName}: ${q}\n\nMost relevant records:\n${answer.context}\n\nEverything they can see (summary):\n${answer.snapshot}\n\nAnswer only from these records, in a few short lines. If the records don't cover it, say so.`,
      draft: () => ({ summary: `Answered: ${q.slice(0, 80)}`, text: answer.text }),
    });
    if (!run.ok) return run;
    return { ok: true, answer: run.mock ? answer.text : run.text, sources: answer.sources, mock: run.mock };
  } catch (error) {
    return fail(error);
  }
}

export async function runDigest(): Promise<Result> {
  try {
    const { user, actor } = await staffActor();
    const { buildDigest } = await import("@/lib/ai/digest");
    const { loadGoogleDay } = await import("@/integrations/google/day");
    const digest = await buildDigest(actor, await loadGoogleDay(user));
    const run = await runAgent("digest", actor, { trigger: "manual", inputRef: null, prompt: digest, draft: () => ({ summary: `Digest for ${user.fullName}`, text: digest }) });
    if (!run.ok) return run;
    return done(run.text, ["/home"]);
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------------------------------------------ */
/* Run now (Settings → Agents)                                            */
/* ------------------------------------------------------------------ */

export async function runAgentNowAction(agentId: string, instruction: string): Promise<{ ok: true; text: string; mock: boolean; sources: string[] } | { ok: false; error: string }> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership") throw new PermissionError("Only Leadership & Ops can run agents from Admin.");
    const text = z.string().trim().max(2000).parse(instruction ?? "");
    const { runAgentNow } = await import("@/lib/ai/run-now");
    const result = await runAgentNow(z.string().min(1).max(80).parse(agentId), actor, text);
    revalidatePath("/admin", "layout");
    return result;
  } catch (error) {
    return fail(error);
  }
}

export type { Actor };
