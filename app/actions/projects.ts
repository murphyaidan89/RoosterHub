"use server";

import { projectDisplayName } from "@/lib/projects/name";
import { teamSummary } from "@/lib/projects/wrap";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { draftDeckSections } from "@/agents/deck/draft";
import { runAgent } from "@/lib/ai/run";
import { agentActorFor, currentActor } from "@/lib/auth/actor";
import { getStore, PermissionError } from "@/lib/db";
import { PROJECT_TEMPLATES, TIERS } from "@/lib/db/types";
import { DECK_SECTIONS } from "@/lib/deck/sections";
import { tierName } from "@/lib/labels";
import { addDays, tasksForTemplate } from "@/lib/projects/template";
import { budgetSheetReady } from "@/lib/budget/ready";
import { startBudgetSheet } from "@/lib/budget/sync";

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
  /** Leadership only: the agreed budget in the client's currency (whole units). Empty uses the package price. */
  budget: z.number().min(0).max(10_000_000).nullable().optional(),
  /** The client's contact for this project; added to the client's contacts. */
  contact: z
    .object({
      name: z.string().trim().max(120),
      email: z.union([z.literal(""), z.string().trim().email("Check the contact's email")]),
      phone: z.string().trim().max(40),
    })
    .nullable()
    .optional(),
  /** The deliverables ticked on the form. Missing means "everything in the package". */
  deliverables: z
    .array(z.object({ title: z.string().trim().min(1).max(200), platform: z.string().trim().max(60), aspect: z.string().trim().max(20), durationSec: z.number().int().min(0).max(36000) }))
    .max(100)
    .nullable()
    .optional(),
  /** Docs, references, decks, assets: links only, nothing is uploaded. */
  links: z
    .array(z.object({ label: z.string().trim().max(200), url: z.string().trim().url("Each link needs a full web address (https://…)"), kind: z.string().trim().max(40) }))
    .max(50)
    .optional(),
});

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
      name: projectDisplayName(client.name, data.name),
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

    // The rows below don't depend on each other, so they're saved side by side.
    // Tasks from the template, dated around the first shoot day.
    const savingTasks = store.insertMany(
      actor,
      "tasks",
      tasksForTemplate(data.template).map((task) => {
        const taskStart = addDays(first, task.offset);
        return {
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
        };
      }),
    );

    // Shoot days.
    const savingShootDays = store.insertMany(
      actor,
      "shootDays",
      dates.map((date, index) => ({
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
      })),
    );

    // The producer is booked on the resource planner for each shoot day.
    const producerId = data.producerId ?? user.id;
    const producer = (await store.list(actor.viewer, "profiles")).find((row) => row.id === producerId);
    const savingAssignments = store.insertMany(
      actor,
      "assignments",
      dates.map((date) => ({
        kind: "staff",
        personId: producerId,
        personName: producer?.fullName ?? user.fullName,
        projectId: project.id,
        start: date,
        end: date,
        hoursPerDay: 10,
        note: "Shoot day",
      })),
    );

    // Deliverables from the package.
    const lastDay = dates[dates.length - 1];
    const deliverableRows = data.deliverables
      ? data.deliverables.map((item) => ({ item: { ...item, platform: item.platform || "Instagram", aspect: item.aspect || "9:16", count: 1 }, i: 0 }))
      : (pack?.deliverables ?? []).flatMap((item) => Array.from({ length: item.count }, (_, i) => ({ item, i })));
    const savingDeliverables = store.insertMany(
      actor,
      "deliverables",
      deliverableRows.map(({ item, i }) => ({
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
      })),
    );

    // Errors surface at the Promise.all below; this stops an early one being reported as unhandled.
    for (const saving of [savingTasks, savingShootDays, savingAssignments, savingDeliverables]) saving.catch(() => undefined);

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
    // AI-drafted sections are written as the Deck builder agent, the rest as the person.
    const sectionRow = ({ spec, position }: (typeof sections)[number]) => ({
        deckId: deck.id,
        projectId: project.id,
        stage: spec.stage,
        kind: spec.kind,
        title: spec.title,
        position,
        content: drafted[spec.kind] ?? "",
        source: spec.source,
        ownerId: null,
        status: (spec.source === "ai" ? "ai_draft" : "in_progress") as "ai_draft" | "in_progress",
        clientVisible: spec.clientVisible,
        crewVisible: spec.crewVisible,
        internalOnly: spec.internalOnly ?? false,
    });
    await Promise.all([
      store.insertMany(agent, "deckSections", sections.filter(({ spec }) => spec.source === "ai").map(sectionRow)),
      store.insertMany(actor, "deckSections", sections.filter(({ spec }) => spec.source !== "ai").map(sectionRow)),
    ]);
    // The agent run is only logged; it runs after the reply so creating isn't held up by the model.
    after(() => runAgent("deck", actor, {
      trigger: "event",
      inputRef: `decks/${deck.id}`,
      prompt: `First draft of the ${project.name} deck.`,
      draft: () => ({
        summary: `First draft of the ${project.name} deck from the template.`,
      }),
    }));

    // Money: Leadership only.
    if (user.role === "leadership") {
      const price = pack ? (await store.list(actor.viewer, "packagePrices")).find((row) => row.packageId === pack.id)?.price : undefined;
      const budget =
        data.budget != null ? { amountCents: Math.round(data.budget * 100), currency: client.currency } : (price ?? { amountCents: 0, currency: client.currency });
      const ready = await budgetSheetReady();
      await store.insert(actor, "projectFinancials", {
        projectId: project.id,
        budget,
        actualCost: { amountCents: 0, currency: budget.currency },
        // A placeholder until the budget sheet below replaces it with the lines' costs.
        forecastCost: {
          amountCents: Math.round(budget.amountCents * 0.62),
          currency: budget.currency,
        },
        ...(ready ? { feePct: null, insurancePct: null } : {}),
      } as never);
      // The Budget tab's line-item sheet, from the package and rate card. Its costs
      // become the forecast; the fee is set so the total matches the agreed budget.
      if (ready) {
        try {
          await startBudgetSheet(store, actor, {
            projectId: project.id,
            pack,
            shootDays: dates.length,
            deliverables: deliverableRows.length,
            agreed: budget.amountCents > 0 ? budget : null,
          });
        } catch (error) {
          console.error("Starting the budget sheet failed", error);
        }
      }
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

    // The client's contact, unless they're already on file.
    const contact = data.contact;
    if (contact && (contact.name || contact.email || contact.phone)) {
      const existing = (await store.list(actor.viewer, "contacts")).find(
        (row) => row.clientId === client.id && ((contact.email && row.email?.toLowerCase() === contact.email.toLowerCase()) || (contact.name && row.name === contact.name)),
      );
      if (existing) {
        await store.update(actor, "contacts", existing.id, { email: contact.email || existing.email, phone: contact.phone || existing.phone });
      } else {
        await store.insert(actor, "contacts", {
          name: contact.name || contact.email || "Client contact",
          clientId: client.id,
          company: client.name,
          jobTitle: null,
          email: contact.email || null,
          phone: contact.phone || null,
          kind: "client",
        });
      }
    }

    const savingLinks = store.insertMany(
      actor,
      "projectLinks",
      (data.links ?? []).map((link) => ({ projectId: project.id, label: link.label || link.url, url: link.url, kind: link.kind || "other" })),
    );

    await Promise.all([savingTasks, savingShootDays, savingAssignments, savingDeliverables, savingLinks]);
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

/**
 * Archives a project: it leaves the project lists, dashboards and the client
 * and crew portals, and everything on it is kept. Leadership & Ops only.
 */
export async function archiveProject(id: string, archive = true): Promise<{ ok: true; message: string; id?: string } | { ok: false; error: string }> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership") throw new PermissionError("Only Leadership & Ops can archive projects.");
    const projectId = z.string().min(1).parse(id);
    const store = getStore();
    const project = await store.get(actor.viewer, "projects", projectId);
    if (!project) return { ok: false, error: "That project doesn't exist." };
    const updated = await store.update(actor, "projects", projectId, { archivedAt: archive ? new Date().toISOString() : null });
    if (archive && !updated.archivedAt) return { ok: false, error: "Archiving needs the 18/12/2026 Supabase update run first (supabase-patch-archive-forecasts-esign.sql)." };
    revalidatePath("/", "layout");
    return { ok: true, message: archive ? `Archived ${project.name}. Find it under Projects → Archived.` : `${project.name} is back in the project lists.` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't change the project." };
  }
}

/**
 * Deletes an archived project for good (tasks, shoot days,
 * bookings, deliverables, budget, links). Leadership & Ops only, and the
 * database checks that too. Files already copied to Google Drive stay there.
 */
export async function deleteProject(id: string): Promise<{ ok: true; message: string; id?: string } | { ok: false; error: string }> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership") throw new PermissionError("Only Leadership & Ops can delete projects.");
    const projectId = z.string().min(1).parse(id);
    const store = getStore();
    const project = await store.get(actor.viewer, "projects", projectId);
    if (!project) return { ok: false, error: "That project has already gone." };
    if (!project.archivedAt) return { ok: false, error: "Archive the project first; only archived projects can be deleted." };
    await store.remove(actor, "projects", projectId);
    revalidatePath("/", "layout");
    return { ok: true, message: `Deleted ${project.name}.` };
  } catch (error) {
    return { ok: false, error: error instanceof PermissionError ? error.message : error instanceof Error ? error.message : "Couldn't delete the project." };
  }
}

/**
 * Files the project's wrap report in Knowledge & templates as a retro (no
 * money in it: the whole team reads Knowledge). Filing again updates it.
 */
export async function fileWrapReport(projectId: string, clientName: string): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  try {
    const { user, actor } = await currentActor();
    if (user.role !== "leadership" && user.role !== "employee") throw new PermissionError("Only the team can file wrap reports.");
    const store = getStore();
    const project = await store.get(actor.viewer, "projects", z.string().min(1).parse(projectId));
    if (!project) throw new Error("Project not found.");
    const [days, dels, rounds, incidents, docs] = await Promise.all([
      store.list(actor.viewer, "shootDays"),
      store.list(actor.viewer, "deliverables"),
      store.list(actor.viewer, "reviewRounds"),
      store.list(actor.viewer, "incidents"),
      store.list(actor.viewer, "knowledgeDocs"),
    ]);
    const mineDays = days.filter((row) => row.projectId === project.id);
    const dayIds = new Set(mineDays.map((row) => row.id));
    const mineDels = dels.filter((row) => row.projectId === project.id);
    const body = teamSummary({
      projectName: project.name,
      code: project.code ?? null,
      client: z.string().max(200).parse(clientName),
      start: project.startDate,
      end: project.endDate,
      shootDays: mineDays.length,
      shootDaysMoved: mineDays.filter((row) => row.status === "moved").length,
      incidents: incidents.filter((row) => dayIds.has(row.shootDayId)).length,
      deliverables: mineDels.length,
      delivered: mineDels.filter((row) => row.status === "delivered").length,
      reviewRoundsUsed: Math.max(0, ...rounds.filter((row) => row.projectId === project.id).map((row) => row.round)),
      reviewRoundsIncluded: project.reviewRounds,
      hours: null,
      hoursByPerson: [],
      feedback: [],
      lessons: "",
    });
    const title = `Wrap report · ${project.code ? `${project.code} · ` : ""}${project.name}`;
    const existing = docs.find((doc) => doc.kind === "retro" && doc.title === title);
    if (existing) {
      // Keep anything the team wrote under "What we'd keep and change".
      const kept = existing.body.split("## What we'd keep and change")[1]?.trim();
      await store.update(actor, "knowledgeDocs", existing.id, { body: kept ? body.replace("Not written yet.", kept) : body });
    } else {
      await store.insert(actor, "knowledgeDocs", { title, kind: "retro", body, tags: ["wrap report", project.code ?? project.name], crewVisible: false, ownerId: user.id });
    }
    revalidatePath("/", "layout");
    return { ok: true, message: existing ? "Wrap report updated in Knowledge & templates." : "Filed in Knowledge & templates. Add what you'd keep and change there." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't file the wrap report." };
  }
}
