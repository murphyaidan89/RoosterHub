import { addDays, format } from "date-fns";

import { DEMO_USERS } from "@/lib/auth/demo-users";
import { inDublin } from "@/lib/dates";
import type {
  AgentBudget,
  AgentRun,
  Client,
  ClientContact,
  ClientFeedback,
  Crew,
  CrewBooking,
  Deliverable,
  FreelancerInvoice,
  Invoice,
  IsoDate,
  Lead,
  Money,
  Project,
  ProjectFinancials,
  ShootDay,
  StaffCapacity,
  Task,
} from "./types";

/**
 * Fictional sample data for the dashboards until M1 seeds the database.
 * Every name, club, hotel and person here is invented (docs/demo-setup.md).
 *
 * Dates are built relative to "today" so the demo never goes stale: there's
 * always a shoot this week, an overdue invoice and a cut awaiting review.
 */

export type SampleData = {
  today: IsoDate;
  clients: Client[];
  clientContacts: ClientContact[];
  projects: Project[];
  projectFinancials: ProjectFinancials[];
  tasks: Task[];
  shootDays: ShootDay[];
  crew: Crew[];
  crewBookings: CrewBooking[];
  deliverables: Deliverable[];
  invoices: Invoice[];
  freelancerInvoices: FreelancerInvoice[];
  clientFeedback: ClientFeedback[];
  leads: Lead[];
  staffCapacity: StaffCapacity[];
  agentRuns: AgentRun[];
  agentBudgets: AgentBudget[];
};

const [NIAMH, CIAN, TOM, AOIFE] = DEMO_USERS.map((user) => user.id);

/** Staff without a demo login. */
const SINEAD = "10000000-0000-4000-8000-000000000011";
const DARRAGH = "10000000-0000-4000-8000-000000000012";
const ORLA = "10000000-0000-4000-8000-000000000013";

const eur = (euros: number): Money => ({ amountCents: Math.round(euros * 100), currency: "EUR" });
const gbp = (pounds: number): Money => ({ amountCents: Math.round(pounds * 100), currency: "GBP" });

export function buildSampleData(now: Date = new Date()): SampleData {
  const base = inDublin(now);
  const day = (offset: number): IsoDate => format(addDays(base, offset), "yyyy-MM-dd");

  const clients: Client[] = [
    { id: "cl-kilbrannagh", name: "Kilbrannagh Golf & Country Club", kind: "golf" },
    { id: "cl-ballyfane", name: "Ballyfane Links", kind: "golf" },
    { id: "cl-carrigmore", name: "Carrigmore Golf Club", kind: "golf" },
    { id: "cl-rathcoole", name: "Rathcoole Castle Golf Resort", kind: "golf" },
    { id: "cl-dunlewey", name: "Dunlewey Bay Golf Club", kind: "golf" },
    { id: "cl-ashgrove", name: "Ashgrove Park Golf Club", kind: "golf" },
    { id: "cl-glenmara", name: "Glenmara Hotel & Spa", kind: "hospitality" },
    { id: "cl-harbour", name: "The Harbour House Hotel", kind: "hospitality" },
    { id: "cl-leinster-classic", name: "Leinster Coastal Classic", kind: "sports" },
  ];

  const clientContacts: ClientContact[] = [{ userId: AOIFE, clientId: "cl-kilbrannagh" }];

  const projects: Project[] = [
    {
      id: "pr-kil-summer",
      name: "Kilbrannagh · Summer membership film",
      clientId: "cl-kilbrannagh",
      template: "golf",
      tier: "eagle",
      producerId: CIAN,
      stage: "shoot_week",
      health: "at_risk",
      startDate: day(-24),
      endDate: day(21),
      nextMilestone: `Shoot day on ${format(addDays(base, 2), "dd/MM/yyyy")}`,
    },
    {
      id: "pr-kil-clubhouse",
      name: "Kilbrannagh · Clubhouse reopening reels",
      clientId: "cl-kilbrannagh",
      template: "golf",
      tier: "birdie",
      producerId: CIAN,
      stage: "post",
      health: "on_track",
      startDate: day(-40),
      endDate: day(6),
      nextMilestone: "Your feedback on cut 2",
    },
    {
      id: "pr-kil-autumn",
      name: "Kilbrannagh · Autumn open highlights",
      clientId: "cl-kilbrannagh",
      template: "golf",
      tier: "birdie",
      producerId: SINEAD,
      stage: "wrapped",
      health: "on_track",
      startDate: day(-95),
      endDate: day(-52),
      nextMilestone: "Complete",
    },
    {
      id: "pr-ballyfane",
      name: "Ballyfane Links · Championship course tour",
      clientId: "cl-ballyfane",
      template: "golf",
      tier: "albatross",
      producerId: SINEAD,
      stage: "pre_production",
      health: "on_track",
      startDate: day(-10),
      endDate: day(38),
      nextMilestone: "Recce on site",
    },
    {
      id: "pr-carrigmore",
      name: "Carrigmore · New members' social series",
      clientId: "cl-carrigmore",
      template: "golf",
      tier: "birdie",
      producerId: CIAN,
      stage: "estimate_sent",
      health: "on_track",
      startDate: day(4),
      endDate: day(50),
      nextMilestone: "Estimate approval",
    },
    {
      id: "pr-rathcoole",
      name: "Rathcoole Castle · Resort hero film",
      clientId: "cl-rathcoole",
      template: "golf",
      tier: "albatross",
      producerId: SINEAD,
      stage: "post",
      health: "off_track",
      startDate: day(-48),
      endDate: day(3),
      nextMilestone: "Grade and sound mix",
    },
    {
      id: "pr-dunlewey",
      name: "Dunlewey Bay · Winter golf breaks",
      clientId: "cl-dunlewey",
      template: "golf",
      tier: "eagle",
      producerId: CIAN,
      stage: "pre_production",
      health: "on_track",
      startDate: day(-6),
      endDate: day(30),
      nextMilestone: "Deck sign-off",
    },
    {
      id: "pr-ashgrove",
      name: "Ashgrove Park · Pro-am lead",
      clientId: "cl-ashgrove",
      template: "golf",
      tier: null,
      producerId: NIAMH,
      stage: "lead",
      health: "on_track",
      startDate: day(20),
      endDate: day(60),
      nextMilestone: "Discovery call",
    },
    {
      id: "pr-glenmara",
      name: "Glenmara · Spa season campaign",
      clientId: "cl-glenmara",
      template: "hospitality",
      tier: null,
      producerId: SINEAD,
      stage: "delivered",
      health: "on_track",
      startDate: day(-70),
      endDate: day(-5),
      nextMilestone: "Final invoice",
    },
    {
      id: "pr-harbour",
      name: "Harbour House · Christmas dining reels",
      clientId: "cl-harbour",
      template: "hospitality",
      tier: null,
      producerId: CIAN,
      stage: "post",
      health: "at_risk",
      startDate: day(-21),
      endDate: day(5),
      nextMilestone: "Client review",
    },
    {
      id: "pr-leinster",
      name: "Leinster Coastal Classic · Race day coverage",
      clientId: "cl-leinster-classic",
      template: "sports_event",
      tier: null,
      producerId: CIAN,
      stage: "shoot_week",
      health: "on_track",
      startDate: day(-14),
      endDate: day(18),
      nextMilestone: `Race day on ${format(addDays(base, 4), "dd/MM/yyyy")}`,
    },
    {
      id: "pr-glenmara-spring",
      name: "Glenmara · Spring weddings brochure film",
      clientId: "cl-glenmara",
      template: "hospitality",
      tier: null,
      producerId: SINEAD,
      stage: "wrapped",
      health: "on_track",
      startDate: day(-160),
      endDate: day(-120),
      nextMilestone: "Complete",
    },
  ];

  const projectFinancials: ProjectFinancials[] = [
    { projectId: "pr-kil-summer", budget: eur(18500), actualCost: eur(7900), forecastCost: eur(12600) },
    { projectId: "pr-kil-clubhouse", budget: eur(6200), actualCost: eur(3650), forecastCost: eur(4050) },
    { projectId: "pr-kil-autumn", budget: eur(5400), actualCost: eur(3510), forecastCost: eur(3510) },
    { projectId: "pr-ballyfane", budget: eur(32000), actualCost: eur(2400), forecastCost: eur(21500) },
    { projectId: "pr-carrigmore", budget: eur(7800), actualCost: eur(0), forecastCost: eur(5100) },
    { projectId: "pr-rathcoole", budget: eur(28500), actualCost: eur(27900), forecastCost: eur(31200) },
    { projectId: "pr-dunlewey", budget: eur(14200), actualCost: eur(950), forecastCost: eur(9400) },
    { projectId: "pr-glenmara", budget: eur(16800), actualCost: eur(10750), forecastCost: eur(10750) },
    { projectId: "pr-harbour", budget: eur(8900), actualCost: eur(6100), forecastCost: eur(7300) },
    { projectId: "pr-leinster", budget: eur(22500), actualCost: eur(9800), forecastCost: eur(15400) },
    { projectId: "pr-glenmara-spring", budget: eur(12400), actualCost: eur(8030), forecastCost: eur(8030) },
  ];

  const tasks: Task[] = [
    { id: "t-1", title: "Confirm backup date with Kilbrannagh", projectId: "pr-kil-summer", assigneeId: CIAN, due: day(0), status: "in_progress", priority: "high" },
    { id: "t-2", title: "Send call sheet for summer film shoot", projectId: "pr-kil-summer", assigneeId: CIAN, due: day(1), status: "todo", priority: "high" },
    { id: "t-3", title: "Turn client comments on cut 2 into edit notes", projectId: "pr-kil-clubhouse", assigneeId: CIAN, due: day(-2), status: "todo", priority: "high" },
    { id: "t-4", title: "Book drone operator for race day", projectId: "pr-leinster", assigneeId: CIAN, due: day(-1), status: "blocked", priority: "high" },
    { id: "t-5", title: "Shot list for finish-line coverage", projectId: "pr-leinster", assigneeId: CIAN, due: day(2), status: "in_progress", priority: "normal" },
    { id: "t-6", title: "Chase music licence for dining reels", projectId: "pr-harbour", assigneeId: CIAN, due: day(-4), status: "todo", priority: "normal" },
    { id: "t-7", title: "Draft deck for Dunlewey winter breaks", projectId: "pr-dunlewey", assigneeId: CIAN, due: day(3), status: "in_progress", priority: "normal" },
    { id: "t-8", title: "Follow up on Carrigmore estimate", projectId: "pr-carrigmore", assigneeId: CIAN, due: day(5), status: "todo", priority: "low" },
    { id: "t-9", title: "Upload clubhouse selects to Frame.io", projectId: "pr-kil-clubhouse", assigneeId: CIAN, due: day(-6), status: "done", priority: "normal" },
    { id: "t-10", title: "Recce Ballyfane 17th and 18th", projectId: "pr-ballyfane", assigneeId: SINEAD, due: day(2), status: "todo", priority: "normal" },
    { id: "t-11", title: "Grade Rathcoole hero film", projectId: "pr-rathcoole", assigneeId: DARRAGH, due: day(-1), status: "in_progress", priority: "high" },
    { id: "t-12", title: "Sound mix Rathcoole hero film", projectId: "pr-rathcoole", assigneeId: ORLA, due: day(2), status: "todo", priority: "high" },
    { id: "t-13", title: "Cut 1 of dining reels", projectId: "pr-harbour", assigneeId: DARRAGH, due: day(1), status: "in_progress", priority: "normal" },
    { id: "t-14", title: "Pull Glenmara stills for case study", projectId: "pr-glenmara", assigneeId: ORLA, due: day(6), status: "todo", priority: "low" },
  ];

  const shootDays: ShootDay[] = [
    { id: "sd-kil-1", projectId: "pr-kil-summer", date: day(2), backupDate: day(5), location: "Kilbrannagh, Co. Wicklow", callTime: "06:45", weatherRisk: "poor", callSheet: "draft" },
    { id: "sd-kil-2", projectId: "pr-kil-summer", date: day(3), backupDate: day(6), location: "Kilbrannagh, Co. Wicklow", callTime: "07:30", weatherRisk: "watch", callSheet: "not_started" },
    { id: "sd-leinster", projectId: "pr-leinster", date: day(4), backupDate: null, location: "Bray seafront, Co. Wicklow", callTime: "08:00", weatherRisk: "watch", callSheet: "sent" },
    { id: "sd-dunlewey", projectId: "pr-dunlewey", date: day(12), backupDate: day(14), location: "Dunlewey Bay, Co. Donegal", callTime: "07:15", weatherRisk: "clear", callSheet: "not_started" },
    { id: "sd-ballyfane", projectId: "pr-ballyfane", date: day(19), backupDate: day(20), location: "Ballyfane, Co. Kerry", callTime: "06:30", weatherRisk: "clear", callSheet: "not_started" },
    { id: "sd-harbour", projectId: "pr-harbour", date: day(-12), backupDate: null, location: "Harbour House, Kinsale, Co. Cork", callTime: "09:00", weatherRisk: "clear", callSheet: "sent" },
    { id: "sd-glenmara", projectId: "pr-glenmara", date: day(-38), backupDate: null, location: "Glenmara, Co. Galway", callTime: "07:30", weatherRisk: "clear", callSheet: "sent" },
    { id: "sd-kil-autumn", projectId: "pr-kil-autumn", date: day(-62), backupDate: null, location: "Kilbrannagh, Co. Wicklow", callTime: "07:00", weatherRisk: "clear", callSheet: "sent" },
    { id: "sd-rathcoole", projectId: "pr-rathcoole", date: day(-30), backupDate: null, location: "Rathcoole, Co. Kildare", callTime: "07:00", weatherRisk: "clear", callSheet: "sent" },
  ];

  const crew: Crew[] = [
    { id: "cr-tom", userId: TOM, name: "Tom Ashworth", role: "Camera operator" },
    { id: "cr-grainne", userId: null, name: "Gráinne Keogh", role: "Drone pilot" },
    { id: "cr-ewan", userId: null, name: "Ewan Fairley", role: "Sound recordist" },
    { id: "cr-maeve", userId: null, name: "Maeve Lally", role: "Camera assistant" },
  ];

  const crewBookings: CrewBooking[] = [
    { id: "cb-1", crewId: "cr-tom", shootDayId: "sd-kil-1", role: "Camera operator", status: "confirmed", holdExpires: null },
    { id: "cb-2", crewId: "cr-tom", shootDayId: "sd-kil-2", role: "Camera operator", status: "confirmed", holdExpires: null },
    { id: "cb-3", crewId: "cr-tom", shootDayId: "sd-dunlewey", role: "Camera operator", status: "pencil", holdExpires: day(3) },
    { id: "cb-4", crewId: "cr-tom", shootDayId: "sd-ballyfane", role: "B camera", status: "pencil", holdExpires: day(8) },
    { id: "cb-5", crewId: "cr-tom", shootDayId: "sd-rathcoole", role: "Camera operator", status: "confirmed", holdExpires: null },
    { id: "cb-11", crewId: "cr-tom", shootDayId: "sd-harbour", role: "Camera operator", status: "confirmed", holdExpires: null },
    { id: "cb-12", crewId: "cr-tom", shootDayId: "sd-glenmara", role: "B camera", status: "confirmed", holdExpires: null },
    { id: "cb-13", crewId: "cr-tom", shootDayId: "sd-kil-autumn", role: "Camera operator", status: "confirmed", holdExpires: null },
    { id: "cb-6", crewId: "cr-grainne", shootDayId: "sd-kil-1", role: "Drone pilot", status: "confirmed", holdExpires: null },
    { id: "cb-7", crewId: "cr-ewan", shootDayId: "sd-kil-1", role: "Sound recordist", status: "pencil", holdExpires: day(1) },
    { id: "cb-8", crewId: "cr-maeve", shootDayId: "sd-leinster", role: "Camera assistant", status: "confirmed", holdExpires: null },
    { id: "cb-9", crewId: "cr-ewan", shootDayId: "sd-leinster", role: "Sound recordist", status: "confirmed", holdExpires: null },
    { id: "cb-10", crewId: "cr-grainne", shootDayId: "sd-leinster", role: "Drone pilot", status: "pencil", holdExpires: day(1) },
  ];

  const deliverables: Deliverable[] = [
    { id: "dl-1", projectId: "pr-kil-clubhouse", title: "Reopening reel · 9:16", platform: "Instagram", due: day(4), status: "client_review", reviewRound: 2, reviewSentOn: day(-2) },
    { id: "dl-2", projectId: "pr-kil-clubhouse", title: "Members' welcome · 16:9", platform: "YouTube", due: day(6), status: "client_review", reviewRound: 1, reviewSentOn: day(-1) },
    { id: "dl-3", projectId: "pr-kil-clubhouse", title: "Bar and terrace teaser · 1:1", platform: "Facebook", due: day(6), status: "in_edit", reviewRound: null, reviewSentOn: null },
    { id: "dl-4", projectId: "pr-rathcoole", title: "Resort hero film · 16:9", platform: "Website", due: day(3), status: "internal_review", reviewRound: null, reviewSentOn: null },
    { id: "dl-5", projectId: "pr-rathcoole", title: "Hero cut-downs · 9:16", platform: "Instagram", due: day(5), status: "in_edit", reviewRound: null, reviewSentOn: null },
    { id: "dl-6", projectId: "pr-harbour", title: "Christmas menu reel", platform: "Instagram", due: day(5), status: "client_review", reviewRound: 1, reviewSentOn: day(-3) },
    { id: "dl-7", projectId: "pr-glenmara", title: "Spa season film · 16:9", platform: "Website", due: day(-8), status: "delivered", reviewRound: null, reviewSentOn: null },
    { id: "dl-8", projectId: "pr-kil-autumn", title: "Autumn open highlights", platform: "YouTube", due: day(-55), status: "delivered", reviewRound: null, reviewSentOn: null },
  ];

  const invoices: Invoice[] = [
    { id: "in-1", number: "MAV-1041", clientId: "cl-kilbrannagh", projectId: "pr-kil-autumn", amount: eur(5400), issued: day(-60), due: day(-30), status: "paid", paidOn: day(-33) },
    { id: "in-2", number: "MAV-1052", clientId: "cl-kilbrannagh", projectId: "pr-kil-clubhouse", amount: eur(3100), issued: day(-40), due: day(-10), status: "issued", paidOn: null },
    { id: "in-3", number: "MAV-1058", clientId: "cl-kilbrannagh", projectId: "pr-kil-summer", amount: eur(9250), issued: day(-24), due: day(6), status: "issued", paidOn: null },
    { id: "in-4", number: "MAV-1059", clientId: "cl-kilbrannagh", projectId: "pr-kil-summer", amount: eur(9250), issued: day(0), due: day(30), status: "draft", paidOn: null },
    { id: "in-5", number: "MAV-1044", clientId: "cl-glenmara", projectId: "pr-glenmara", amount: eur(8400), issued: day(-70), due: day(-40), status: "paid", paidOn: day(-41) },
    { id: "in-6", number: "MAV-1063", clientId: "cl-glenmara", projectId: "pr-glenmara", amount: eur(8400), issued: day(-5), due: day(25), status: "issued", paidOn: null },
    { id: "in-7", number: "MAV-1047", clientId: "cl-rathcoole", projectId: "pr-rathcoole", amount: eur(14250), issued: day(-48), due: day(-18), status: "paid", paidOn: day(-20) },
    { id: "in-8", number: "MAV-1049", clientId: "cl-harbour", projectId: "pr-harbour", amount: eur(4450), issued: day(-45), due: day(-15), status: "issued", paidOn: null },
    { id: "in-9", number: "MAV-1055", clientId: "cl-leinster-classic", projectId: "pr-leinster", amount: eur(11250), issued: day(-14), due: day(16), status: "issued", paidOn: null },
    { id: "in-10", number: "MAV-1050", clientId: "cl-ballyfane", projectId: "pr-ballyfane", amount: eur(9600), issued: day(-10), due: day(20), status: "paid", paidOn: day(-3) },
    { id: "in-11", number: "MAV-1021", clientId: "cl-glenmara", projectId: "pr-glenmara-spring", amount: eur(12400), issued: day(-150), due: day(-120), status: "paid", paidOn: day(-118) },
    { id: "in-12", number: "MAV-1033", clientId: "cl-dunlewey", projectId: "pr-dunlewey", amount: eur(7100), issued: day(-6), due: day(24), status: "issued", paidOn: null },
    { id: "in-13", number: "MAV-1036", clientId: "cl-rathcoole", projectId: "pr-rathcoole", amount: eur(14250), issued: day(-100), due: day(-70), status: "paid", paidOn: day(-75) },
  ];

  const freelancerInvoices: FreelancerInvoice[] = [
    { id: "fi-1", crewId: "cr-tom", projectId: "pr-rathcoole", reference: "TA-031", amount: eur(1300), submitted: day(-28), status: "paid", paidOn: day(-12) },
    { id: "fi-2", crewId: "cr-tom", projectId: "pr-kil-autumn", reference: "TA-027", amount: eur(650), submitted: day(-58), status: "paid", paidOn: day(-40) },
    { id: "fi-3", crewId: "cr-tom", projectId: "pr-glenmara", reference: "TA-034", amount: eur(975), submitted: day(-9), status: "approved", paidOn: null },
    { id: "fi-4", crewId: "cr-tom", projectId: "pr-harbour", reference: "TA-035", amount: eur(650), submitted: day(-4), status: "submitted", paidOn: null },
    { id: "fi-5", crewId: "cr-grainne", projectId: "pr-rathcoole", reference: "GK-112", amount: eur(1500), submitted: day(-27), status: "paid", paidOn: day(-11) },
    { id: "fi-6", crewId: "cr-ewan", projectId: "pr-leinster", reference: "EF-0098", amount: gbp(560), submitted: day(-3), status: "submitted", paidOn: null },
  ];

  const clientFeedback: ClientFeedback[] = [
    { id: "fb-1", clientId: "cl-kilbrannagh", projectId: "pr-kil-autumn", date: day(-50), score: 5, comment: "Highlights went down a storm with members." },
    { id: "fb-2", clientId: "cl-kilbrannagh", projectId: "pr-kil-clubhouse", date: day(-8), score: 4, comment: "Love the first cut, a few timing tweaks." },
    { id: "fb-3", clientId: "cl-glenmara", projectId: "pr-glenmara", date: day(-4), score: 5, comment: "Exactly the calm, premium feel we wanted." },
    { id: "fb-4", clientId: "cl-rathcoole", projectId: "pr-rathcoole", date: day(-9), score: 3, comment: "Worried about the delivery date slipping." },
    { id: "fb-5", clientId: "cl-harbour", projectId: "pr-harbour", date: day(-6), score: 4, comment: "Great shoot day, team were brilliant." },
    { id: "fb-6", clientId: "cl-glenmara", projectId: "pr-glenmara-spring", date: day(-118), score: 4, comment: "Lovely film, the edit took a round longer than planned." },
    { id: "fb-7", clientId: "cl-leinster-classic", projectId: "pr-leinster", date: day(-7), score: 5, comment: "Really organised pre-production." },
  ];

  const leads: Lead[] = [
    { id: "ld-1", name: "Ashgrove Park · Pro-am", stage: "qualified", value: eur(12000), probability: 40 },
    { id: "ld-2", name: "Carrigmore · Social series", stage: "estimate_sent", value: eur(7800), probability: 60 },
    { id: "ld-3", name: "Seaview Lodge · Summer stays", stage: "new", value: eur(9500), probability: 15 },
    { id: "ld-4", name: "Kilbrannagh · Junior academy", stage: "negotiating", value: eur(6400), probability: 75 },
    { id: "ld-5", name: "Ballyfane Links · Member stories", stage: "estimate_sent", value: eur(15000), probability: 50 },
    { id: "ld-6", name: "Corrib Shore Hotel · Rebrand", stage: "new", value: eur(21000), probability: 10 },
    { id: "ld-7", name: "Rathcoole Castle · Golf weekends", stage: "lost", value: eur(8000), probability: 0 },
    { id: "ld-8", name: "Dunlewey Bay · Winter breaks", stage: "won", value: eur(14200), probability: 100 },
  ];

  const staffCapacity: StaffCapacity[] = [
    { userId: CIAN, name: "Cian Doyle", role: "Producer", capacityHours: 37.5, bookedHours: 41 },
    { userId: SINEAD, name: "Sinéad Walsh", role: "Producer", capacityHours: 37.5, bookedHours: 30 },
    { userId: DARRAGH, name: "Darragh Kenny", role: "Editor", capacityHours: 37.5, bookedHours: 36 },
    { userId: ORLA, name: "Orla Hegarty", role: "Editor & colourist", capacityHours: 30, bookedHours: 18 },
    { userId: NIAMH, name: "Niamh Gallagher", role: "Managing Director", capacityHours: 37.5, bookedHours: 22 },
  ];

  const agentRuns: AgentRun[] = [
    ...Array.from({ length: 22 }, (_, i): AgentRun => ({
      id: `ar-digest-${i}`,
      agent: "Daily digest",
      date: day(-i),
      status: "succeeded",
      cost: eur(0.18),
    })),
    { id: "ar-deck-1", agent: "Deck builder", date: day(-6), status: "succeeded", cost: eur(1.42) },
    { id: "ar-deck-2", agent: "Deck builder", date: day(-1), status: "awaiting_approval", cost: eur(1.37) },
    { id: "ar-crew-1", agent: "Crew finder", date: day(-3), status: "succeeded", cost: eur(2.1) },
    { id: "ar-crew-2", agent: "Crew finder", date: day(-2), status: "awaiting_approval", cost: eur(1.96) },
    { id: "ar-weather-1", agent: "Weather watch", date: day(-1), status: "succeeded", cost: eur(0.12) },
    { id: "ar-weather-2", agent: "Weather watch", date: day(0), status: "awaiting_approval", cost: eur(0.12) },
    { id: "ar-review-1", agent: "Review feedback", date: day(-2), status: "succeeded", cost: eur(0.64) },
    { id: "ar-review-2", agent: "Review feedback", date: day(-4), status: "failed", cost: eur(0.08) },
    { id: "ar-estimate-1", agent: "Estimate drafter", date: day(-9), status: "succeeded", cost: eur(0.9) },
  ];

  const agentBudgets: AgentBudget[] = [
    { agent: "Daily digest", monthlyBudget: eur(10) },
    { agent: "Deck builder", monthlyBudget: eur(15) },
    { agent: "Crew finder", monthlyBudget: eur(15) },
    { agent: "Weather watch", monthlyBudget: eur(5) },
    { agent: "Review feedback", monthlyBudget: eur(8) },
    { agent: "Estimate drafter", monthlyBudget: eur(8) },
  ];

  return {
    today: day(0),
    clients,
    clientContacts,
    projects,
    projectFinancials,
    tasks,
    shootDays,
    crew,
    crewBookings,
    deliverables,
    invoices,
    freelancerInvoices,
    clientFeedback,
    leads,
    staffCapacity,
    agentRuns,
    agentBudgets,
  };
}
