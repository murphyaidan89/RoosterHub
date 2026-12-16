"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { draftDeckSections } from "@/agents/deck/draft";
import { runAgent } from "@/lib/ai/run";
import { agentActorFor, currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { PROJECT_TEMPLATES, TIERS } from "@/lib/db/types";
import { DECK_SECTIONS } from "@/lib/deck/sections";
import { tierName } from "@/lib/labels";
import { addDays, tasksForTemplate } from "@/lib/projects/template";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date");

const projectSchema = z.object({
  name: z.string().trim().min(3, "Give the project a name"),
  clientId: z.string().min(1, "Choose a client"),
  template: z.enum(PROJECT_TEMPLATES),
  tier: z.enum(TIERS).nullable(),
  producerId: z.string().nullable(),
  locationId: z.string().nullable(),
  newPlace: z
    .object({
      name: z.string(),
      address: z.string(),
      lat: z.number(),
      lng: z.number(),
    })
    .nullable(),
  shootDates: z.array(isoDate).min(1, "Add at least one shoot date").max(10),
  backupDate: isoDate.nullable(),
  outdoor: z.boolean(),
  summary: z.string().trim().max(2000).nullable(),
});

/** Runs inserts a few at a time: a new project makes 50+ rows, and one by one that took over ten seconds. */
async function inBatches<T>(items: T[], run: (item: T) => Promise<void>, size = 8) {
  for (let start = 0; start < items.length; start += size) await Promise.all(items.slice(start, start + size).map(run));
}

export type NewProjectInput = z.input<typeof projectSchema>;

/**
 * The new-project wizard: one project from a template, with its task plan,
 * shoot days, deck (AI sections drafted), deliverables from the package and,
 * for Leadership, the budget and billing schedule.
 */
export async function createProject(input: NewProjectInput): Promise<{ ok: true; message: string; id: string } | { ok: false; error: string }> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can create projects.");
    const data = projectSchema.parse(input);
    const store = getStore();
    const dates = [...data.shootDates].sort();
    const first = dates[0];

    let locationId = data.locationId;
    let placeName = "";
    if (!locationId && data.newPlace) {
      const created = await store.insert(actor, "locations", {
        name: data.newPlace.name,
        kind: data.template === "golf" ? "golf_club" : data.template === "hospitality" ? "hotel" : "venue",
        address: data.newPlace.address,
        lat: data.newPlace.lat,
        lng: data.newPlace.lng,
        contactName: null,
        contactPhone: null,
        parking: null,
        reportTo: null,
        rules: null,
        permitNeeded: false,
        what3words: null,
        nearestAe: null,
        notes: null,
      });
      locationId = created.id;
    }
    const location = locationId ? await store.get(actor.viewer, "locations", locationId) : null;
    placeName = location?.name ?? data.newPlace?.name ?? "";

    const client = await store.get(actor.viewer, "clients", data.clientId);
    if (!client) throw new Error("Client not found.");
    const packages = await store.list(actor.viewer, "packages");
    const pack = data.tier ? packages.find((row) => row.template === data.template && row.tier === data.tier) : undefined;
    const lastTask = Math.max(...tasksForTemplate(data.template).map((task) => task.offset + (task.length ?? 0)));
    const start = addDays(first, -21);
    const end = addDays(dates[dates.length - 1], lastTask);

    const project = await store.insert(actor, "projects", {
      name: `${client.name.split(" ")[0]} · ${data.name}`,
      clientId: data.clientId,
      template: data.template,
      tier: data.tier,
      producerId: data.producerId ?? user.id,
      stage: "pre_production",
      health: "on_track",
      startDate: start,
      endDate: end,
      nextMilestone: "Kick-off call and brief",
      locationId,
      summary: data.summary,
      driveUrl: null,
      frameioUrl: null,
      mondayId: null,
      reviewRounds: pack?.reviewRounds ?? 2,
      rainLimitPct: 60,
      windLimitMph: data.template === "golf" ? 20 : 25,
    });

    // Tasks from the template, dated around the first shoot day.
    await inBatches(tasksForTemplate(data.template), async (task) => {
      const taskStart = addDays(first, task.offset);
      await store.insert(actor, "tasks", {
        title: task.title,
        projectId: project.id,
        phase: task.phase,
        assigneeId: task.phase === "post" ? null : (data.producerId ?? user.id),
        start: taskStart,
        due: addDays(taskStart, task.length ?? 0),
        status: "todo",
        priority: task.offset === 0 ? "high" : "normal",
        parentId: null,
        dependsOn: null,
        notes: null,
        lastConfirmedAt: null,
        snoozedUntil: null,
        mondayId: null,
      });
    });

    // Shoot days.
    await inBatches([...dates.entries()], async ([index, date]) => {
      await store.insert(actor, "shootDays", {
        projectId: project.id,
        date,
        backupDate: index === 0 ? data.backupDate : null,
        location: placeName || "To be confirmed",
        locationId,
        dayNumber: index + 1,
        callTime: "06:30",
        firstShot: "07:15",
        lunch: "12:30",
        wrapTime: "18:00",
        outdoor: data.outdoor,
        weatherRisk: "clear",
        callSheet: "not_started",
        status: "planned",
        runningOrder: [
          { time: "06:30", item: "Crew call, kit check" },
          { time: "07:15", item: "First set-up" },
          { time: "12:30", item: "Lunch" },
          { time: "17:00", item: "Golden hour" },
          { time: "18:00", item: "Wrap and offload" },
        ],
        notes: null,
      });
    });

    // The producer is booked on the resource planner for each shoot day.
    const producerId = data.producerId ?? user.id;
    const producer = (await store.list(actor.viewer, "profiles")).find((row) => row.id === producerId);
    await inBatches(dates, async (date) => {
      await store.insert(actor, "assignments", {
        kind: "staff",
        personId: producerId,
        personName: producer?.fullName ?? user.fullName,
        projectId: project.id,
        start: date,
        end: date,
        hoursPerDay: 10,
        note: "Shoot day",
      });
    });

    // Deliverables from the package.
    const lastDay = dates[dates.length - 1];
    const deliverableRows = (pack?.deliverables ?? []).flatMap((item) => Array.from({ length: item.count }, (_, i) => ({ item, i })));
    await inBatches(deliverableRows, async ({ item, i }) => {
      await store.insert(actor, "deliverables", {
        projectId: project.id,
        title: item.count > 1 ? `${item.title} ${i + 1}` : item.title,
        platform: item.platform,
        aspect: item.aspect,
        durationSec: item.durationSec,
        captions: true,
        version: 0,
        due: addDays(lastDay, pack?.turnaroundDays ?? 14),
        status: "in_edit",
        editStage: "ingest",
        editorId: null,
        reviewRound: null,
        reviewSentOn: null,
        internalApprovedBy: null,
        qcPassed: false,
        aiAssisted: false,
        fileUrl: null,
      });
    });

    // Deck, with the AI sections drafted from what we know so far.
    const deck = await store.insert(actor, "decks", {
      projectId: project.id,
      version: 1,
      status: "ai_draft",
      shareLink: null,
      clientApprovedOn: null,
      lockedBy: null,
    });
    const drafted = draftDeckSections({
      projectName: project.name,
      clientName: client.name,
      template: data.template,
      tierLabel: tierName(data.template, data.tier),
      place: placeName,
      objective: data.summary ?? "",
      keyMessages: "",
      audience: "",
      mustHaves: "",
      toneWords: [],
      platforms: pack?.formats ?? [],
    });
    const agent = agentActorFor(user, "Deck builder");
    const sections = DECK_SECTIONS.filter((spec) => !(spec.golfOnly && data.template !== "golf")).map((spec, position) => ({ spec, position }));
    await inBatches(sections, async ({ spec, position }) => {
      await store.insert(spec.source === "ai" ? agent : actor, "deckSections", {
        deckId: deck.id,
        projectId: project.id,
        stage: spec.stage,
        kind: spec.kind,
        title: spec.title,
        position,
        content: drafted[spec.kind] ?? "",
        source: spec.source,
        ownerId: null,
        status: spec.source === "ai" ? "ai_draft" : "in_progress",
        clientVisible: spec.clientVisible,
        crewVisible: spec.crewVisible,
        internalOnly: spec.internalOnly ?? false,
      });
    });
    await runAgent("deck", actor, {
      trigger: "event",
      inputRef: `decks/${deck.id}`,
      prompt: `First draft of the ${project.name} deck.`,
      draft: () => ({
        summary: `First draft of the ${project.name} deck from the template.`,
      }),
    });

    // Money: Leadership only.
    if (user.role === "leadership") {
      const price = pack ? (await store.list(actor.viewer, "packagePrices")).find((row) => row.packageId === pack.id)?.price : undefined;
      const budget = price ?? { amountCents: 0, currency: client.currency };
      await store.insert(actor, "projectFinancials", {
        projectId: project.id,
        budget,
        actualCost: { amountCents: 0, currency: budget.currency },
        forecastCost: {
          amountCents: Math.round(budget.amountCents * 0.62),
          currency: budget.currency,
        },
      });
      if (budget.amountCents > 0) {
        const half = Math.round(budget.amountCents / 2);
        await store.insert(actor, "billingMilestones", {
          projectId: project.id,
          kind: "deposit",
          label: "50% deposit on booking",
          pct: 50,
          amount: { amountCents: half, currency: budget.currency },
          due: addDays(first, -14),
          status: "planned",
          invoiceId: null,
        });
        await store.insert(actor, "billingMilestones", {
          projectId: project.id,
          kind: "final",
          label: "50% on delivery",
          pct: 50,
          amount: {
            amountCents: budget.amountCents - half,
            currency: budget.currency,
          },
          due: end,
          status: "planned",
          invoiceId: null,
        });
      }
    }

    revalidatePath("/", "layout");
    return { ok: true, message: "Project created.", id: project.id };
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        ok: false,
        error: error.issues.map((issue) => issue.message).join(". "),
      };
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Something went wrong.",
    };
  }
}
