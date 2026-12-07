import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { ActivityEntry, EmailThread, KnowledgeDoc } from "./types";

/** Knowledge base, inbox threads and recent activity for the starting records. */

const [NIAMH, CIAN] = DEMO_USERS.map((user) => user.id);
const SINEAD = "10000000-0000-4000-8000-000000000011";
const DARRAGH = "10000000-0000-4000-8000-000000000012";
const FIONA = "10000000-0000-4000-8000-000000000015";

type Helpers = { day: (offset: number) => string; at: (offset: number, hh?: number, mm?: number) => string; dmy: (offset: number) => string; stamp: string };

export function buildContent({ at, dmy, stamp }: Helpers) {
  const audit = (id: string, by = NIAMH, actorType: "person" | "agent" = "person") => ({
    id,
    createdAt: stamp,
    updatedAt: stamp,
    createdBy: by,
    updatedBy: by,
    actorType,
  });

  const knowledgeDocs: KnowledgeDoc[] = [
    {
      ...audit("kb-shoot-sop"),
      title: "How we run a shoot day",
      kind: "sop",
      tags: ["shoot", "production", "safety"],
      crewVisible: true,
      ownerId: SINEAD,
      body: [
        "## Before the day",
        "- Call sheet out by 17:00 the day before, with the weather and the backup date.",
        "- Confirm every crew member has opened and confirmed the call sheet. Chase anyone who hasn't by 19:00.",
        "- Charge batteries, format cards in camera, label drives.",
        "",
        "## On the day",
        "- Report to the contact named on the call sheet. Golf clubs: the pro shop unless told otherwise.",
        "- Members have priority on the course. Hold for play; never film members without consent.",
        "- Spotter for any camera position near a landing zone (see the Rathcoole near miss).",
        "",
        "## Wrap",
        "- Offload every card to two drives and verify checksums before a card is cleared. Log it in the hub.",
        "- Log any incident, however small, the same day.",
      ].join("\n"),
    },
    {
      ...audit("kb-offload"),
      title: "Card offload and verification",
      kind: "sop",
      tags: ["footage", "data", "shoot"],
      crewVisible: true,
      ownerId: DARRAGH,
      body: "1. Copy the card to the RAID and a shuttle drive.\n2. Verify with checksums (xxHash) on both copies.\n3. Log card, camera, drives and who did it in the hub's offload log.\n4. Only mark a card cleared once two verified copies exist. The hub won't let you before.\n5. Upload proxies to Frame.io the same night.",
    },
    {
      ...audit("kb-delivery-specs"),
      title: "Delivery specs per platform",
      kind: "spec",
      tags: ["post", "delivery", "social"],
      crewVisible: false,
      ownerId: DARRAGH,
      body: "| Platform | Ratio | Max length | Notes |\n| --- | --- | --- | --- |\n| Instagram Reels | 9:16 | 90s | Captions burned in; keep text out of the bottom 20% |\n| TikTok | 9:16 | 60s ideal | Hook in the first second |\n| YouTube | 16:9 | Any | Chapters for course tours |\n| Facebook | 1:1 or 4:5 | 60s | Captions on |\n| Website hero | 16:9 | 3 min | Silent-autoplay version without VO |",
    },
    {
      ...audit("kb-naming"),
      title: "File and folder naming",
      kind: "sop",
      tags: ["post", "drive", "frame.io"],
      crewVisible: true,
      ownerId: DARRAGH,
      body: "Project folders: `YYMM_Client_Project`. Cards: `A001`, `B001`, `D001` (drone). Exports: `Client_Deliverable_Ratio_v03.mp4`. The hub creates the Drive and Frame.io folders from this template when a project is set up.",
    },
    {
      ...audit("kb-brief-template"),
      title: "Brief template",
      kind: "template",
      tags: ["brief", "sales"],
      crewVisible: false,
      ownerId: FIONA,
      body: "Objective · Key messages · Audience · Must-haves · Reference links · Tone words · Platforms · Budget range · Key dates.",
    },
    {
      ...audit("kb-call-sheet-template"),
      title: "Call sheet template",
      kind: "template",
      tags: ["call sheet", "production"],
      crewVisible: false,
      ownerId: SINEAD,
      body: "Header, key times, location and map, parking and report-to, club rules, weather and backup date, crew (no rates), client attendees, talent, running order, kit, safety (nearest A&E, first aider, ball-strike risk, drone permissions), logistics, deliverables captured today.",
    },
    {
      ...audit("kb-rams"),
      title: "RAMS: golf course shoots",
      kind: "template",
      tags: ["safety", "golf", "drone"],
      crewVisible: true,
      ownerId: SINEAD,
      body: "Hazards: ball strike, buggies, uneven ground, water hazards, weather, drone operations near people. Controls: spotters, high-vis near play, buggy paths only, drone flights only with written club permission and a cleared area.",
    },
    {
      ...audit("kb-qc"),
      title: "QC checklist",
      kind: "template",
      tags: ["post", "qc"],
      crewVisible: false,
      ownerId: DARRAGH,
      body: "Spelling and names · safe zones · loudness (-14 LUFS social, -23 broadcast) · captions accurate and timed · logo and end card · music licence matches the territory and media · AI-assisted shots labelled.",
    },
    {
      ...audit("kb-retro-rathcoole"),
      title: "Retro: Rathcoole hero film (in progress)",
      kind: "retro",
      tags: ["retro", "golf", "albatross"],
      crewVisible: false,
      ownerId: SINEAD,
      body: "What went well: castle drone at golden hour; the GM interview. What didn't: grade took an extra day; three review rounds of colour notes. Next time: agree a grade reference frame with the client before the shoot.",
    },
    {
      ...audit("kb-trend-1"),
      title: "Trend digest: golf and hospitality on social",
      kind: "trend",
      tags: ["trends", "social", "golf"],
      crewVisible: false,
      ownerId: FIONA,
      body: "- First-person ‘walk the hole with me’ clips continue to outperform drone-only reels.\n- Short pro tips (under 20s) get the most saves.\n- Hotels: ‘ASMR’ detail reels of breakfast and spa rituals are driving shares.",
    },
  ];

  const thread = (
    id: string,
    fields: Omit<EmailThread, "id" | "createdAt" | "updatedAt" | "createdBy" | "updatedBy" | "actorType">,
  ): EmailThread => ({ ...audit(id, CIAN), ...fields });

  const emailThreads: EmailThread[] = [
    thread("em-1", { subject: "Re: Summer shoot, the forecast?", fromName: "Aoife Brennan", fromEmail: "aoife.brennan@kilbrannagh.example", mailbox: "personal", ownerId: CIAN, snippet: "Just saw the forecast for Wednesday, are we still on?", body: `Hi Cian,\n\nJust saw the forecast for ${dmy(2)} and it looks grim. Are we still going ahead? I need to let members know by tomorrow if the course will be busy with filming.\n\nThanks,\nAoife`, receivedAt: at(0, 8, 12), clientId: "cl-kilbrannagh", projectId: "pr-kil-summer", unread: true, needsReply: true, summary: "Aoife is worried about the forecast and needs to tell members by tomorrow whether filming goes ahead.", draftReply: `Hi Aoife,\n\nGood timing: our weather check this morning recommends moving day 1 to the backup date, ${dmy(5)}. I'll confirm within the hour once the crew are locked in, so you can let members know today.\n\nBest,\nCian`, status: "open" }),
    thread("em-2", { subject: "Cut 2 feedback (more to follow)", fromName: "Declan Hughes", fromEmail: "pro@kilbrannagh.example", mailbox: "personal", ownerId: CIAN, snippet: "Left a note on Frame.io about the 18th flag.", body: "Hi Cian, I left a note on Frame.io about the flag on the 18th. We changed it in May. Otherwise looks great. Declan", receivedAt: at(-1, 16, 40), clientId: "cl-kilbrannagh", projectId: "pr-kil-clubhouse", unread: false, needsReply: false, summary: "Declan flagged the old flag on the 18th in Frame.io; otherwise happy.", draftReply: null, status: "open" }),
    thread("em-3", { subject: "Permit for race day drone", fromName: "Bray Seafront Events Office", fromEmail: "events@bray.example", mailbox: "personal", ownerId: CIAN, snippet: "Your drone permit application is with the council.", body: "Hello, your drone permit application for the Coastal Classic is with the council. We expect a decision by Thursday. Regards, Events Office", receivedAt: at(-1, 11, 5), clientId: "cl-leinster-classic", projectId: "pr-leinster", unread: false, needsReply: false, summary: "Drone permit decision expected Thursday.", draftReply: null, status: "open" }),
    thread("em-4", { subject: "Junior academy film, can we chat?", fromName: "Aoife Brennan", fromEmail: "aoife.brennan@kilbrannagh.example", mailbox: "hello", ownerId: null, snippet: "We'd love to do something for the junior academy in spring.", body: "Hi team,\n\nWe'd love to do something for the junior academy in spring: six short reels for parents. Budget around €6k. Could we have a quick call next week?\n\nAoife", receivedAt: at(-2, 10, 30), clientId: "cl-kilbrannagh", projectId: null, unread: true, needsReply: true, summary: "Kilbrannagh wants six junior academy reels in spring, about €6k. Asks for a call next week.", draftReply: "Hi Aoife,\n\nLovely idea, and great timing for spring sign-ups. How does Tuesday or Wednesday at 11:00 look for a 20-minute call? I'll bring a couple of ideas.\n\nBest,\nNiamh", status: "open" }),
    thread("em-5", { subject: "New enquiry: hotel rebrand film", fromName: "Tara Whelan", fromEmail: "tara@fairwaymedia.example", mailbox: "hello", ownerId: null, snippet: "Our client Corrib Shore Hotel is rebranding in spring.", body: "Hi Maverick team,\n\nOur client Corrib Shore Hotel is rebranding in spring and needs a hero film and stills. Budget is flexible for the right team. Can you send credentials?\n\nTara", receivedAt: at(-3, 14, 0), clientId: null, projectId: null, unread: false, needsReply: true, summary: "Agency referral: Corrib Shore Hotel rebrand, hero film and stills, asking for credentials.", draftReply: "Hi Tara,\n\nThanks for thinking of us. We'd love to help with Corrib Shore. I'll send our hospitality credentials by Friday, including the Glenmara campaign.\n\nBest,\nNiamh", status: "open" }),
    thread("em-6", { subject: "Remittance advice: MAV-1050", fromName: "Ballyfane Links Accounts", fromEmail: "accounts@ballyfanelinks.example", mailbox: "accounts", ownerId: null, snippet: "Payment of €9,600.00 has been made.", body: "Please find attached remittance advice for invoice MAV-1050, €9,600.00.", receivedAt: at(-3, 9, 15), clientId: "cl-ballyfane", projectId: "pr-ballyfane", unread: false, needsReply: false, summary: "Ballyfane paid MAV-1050 in full.", draftReply: null, status: "archived" }),
    thread("em-7", { subject: "Availability for January?", fromName: "Isla Drummond", fromEmail: "isla.drummond@crew.example", mailbox: "crew", ownerId: null, snippet: "I've a few free days in January if you need a camera op.", body: "Hi folks, I've a few free days in January if you need a camera op for any links courses. Showreel updated. Isla", receivedAt: at(-4, 19, 20), clientId: null, projectId: null, unread: true, needsReply: false, summary: "Isla Drummond (St Andrews, camera op) has free days in January.", draftReply: null, status: "open" }),
    thread("em-8", { subject: "Re: Dunlewey brief", fromName: "Bróna Gillespie", fromEmail: "brona@dunleweybay.example", mailbox: "personal", ownerId: CIAN, snippet: "Can we include the new sauna by the shore?", body: "Hi Cian, one more thing: can we include the new sauna by the shore? Guests love it. Bróna", receivedAt: at(-1, 9, 50), clientId: "cl-dunlewey", projectId: "pr-dunlewey", unread: true, needsReply: true, summary: "Bróna asks to add the new shoreline sauna to the Dunlewey shoot.", draftReply: "Hi Bróna,\n\nAbsolutely. I'll add the sauna to the shot list and the running order for the evening. If you can have it heated for about 17:00 on the day, we'll catch the steam against the bay.\n\nBest,\nCian", status: "open" }),
  ];

  const entry = (id: string, fields: Omit<ActivityEntry, "id" | "createdAt" | "updatedAt" | "createdBy" | "updatedBy" | "actorType">, when: string, actorType: "person" | "agent" = "person"): ActivityEntry => ({
    id,
    createdAt: when,
    updatedAt: when,
    createdBy: fields.actorId,
    updatedBy: fields.actorId,
    actorType,
    ...fields,
  });

  const activityLog: ActivityEntry[] = [
    entry("act-1", { recordTable: "approvals", recordId: "ap-move", projectId: "pr-kil-summer", action: "agent", field: null, oldValue: null, newValue: null, actorId: null, actorName: "Weather watch (AI)", summary: "Weather watch recommended moving Kilbrannagh day 1 to the backup date" }, at(0, 6, 5), "agent"),
    entry("act-2", { recordTable: "callSheets", recordId: "cs-kil-1", projectId: "pr-kil-summer", action: "agent", field: null, oldValue: null, newValue: null, actorId: null, actorName: "Call sheet (AI)", summary: "Call sheet drafted call sheet v1 for Kilbrannagh day 1" }, at(0, 7, 30), "agent"),
    entry("act-3", { recordTable: "tasks", recordId: "t-15", projectId: "pr-kil-summer", action: "updated", field: "status", oldValue: "in_progress", newValue: "done", actorId: CIAN, actorName: "Cian Doyle", summary: "Cian Doyle changed status on “Lock kit list for summer film”" }, at(-3, 15, 10)),
    entry("act-4", { recordTable: "reviewRounds", recordId: "rr-4", projectId: "pr-harbour", action: "updated", field: "status", oldValue: "awaiting_client", newValue: "changes_requested", actorId: null, actorName: "Matt Kiernan (via Frame.io)", summary: "Matt Kiernan requested changes on the Christmas menu reel" }, at(-1, 12, 0)),
    entry("act-5", { recordTable: "invoices", recordId: "in-10", projectId: "pr-ballyfane", action: "updated", field: "status", oldValue: "issued", newValue: "paid", actorId: null, actorName: "Xero sync", summary: "Xero marked MAV-1050 as paid" }, at(-3, 9, 20)),
    entry("act-6", { recordTable: "deckSections", recordId: "ds-dk-kil-summer-concepts", projectId: "pr-kil-summer", action: "approved", field: "status", oldValue: "in_progress", newValue: "client_approved", actorId: DEMO_USERS[3].id, actorName: "Aoife Brennan", summary: "Aoife Brennan approved Concept routes in the client portal" }, at(-4, 11, 0)),
    entry("act-7", { recordTable: "crewBookings", recordId: "cb-14", projectId: "pr-kil-summer", action: "updated", field: "status", oldValue: "pencil", newValue: "confirmed", actorId: CIAN, actorName: "Cian Doyle", summary: "Cian Doyle confirmed Ronan Fitzgerald for Kilbrannagh day 1" }, at(-5, 10, 0)),
  ];

  return { knowledgeDocs, emailThreads, activityLog };
}
