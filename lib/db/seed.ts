import { AGENTS } from "@/agents";
import { draftDeckSections } from "@/agents/deck/draft";
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { DECK_SECTIONS } from "@/lib/deck/sections";
import type { Row, TableName } from "./registry";
import { buildCrew } from "./seed-crew";
import { buildContent } from "./seed-content";
import { calendar, eur, gbp, rowsFor } from "./seed-helpers";
import type * as T from "./types";
import { DEFAULT_FEE_PCT, DEFAULT_INSURANCE_PCT, feeToMatch, financialsFromSheet, lineEstimateCents, sheetTotals } from "@/lib/budget/sheet";

/**
 * The hub's starting records (docs/demo-setup.md): nine clubs and hotels,
 * eleven projects at every stage, ~40 crew, a shoot this week with a bad
 * forecast, a cut waiting on client comments, invoices paid, due and
 * overdue, and a project over budget. Every name is invented.
 *
 * Dates are relative to today so the hub never goes stale. Settings →
 * Workspace → "Restore starting records" rebuilds exactly this.
 */
export type SeedData = { [N in TableName]: Row<N>[] };

export const [AIDAN, CIAN, TOM, AOIFE] = DEMO_USERS.map((user) => user.id);
export const SINEAD = "10000000-0000-4000-8000-000000000011";
export const DARRAGH = "10000000-0000-4000-8000-000000000012";
export const ORLA = "10000000-0000-4000-8000-000000000013";
export const RUAIRI = "10000000-0000-4000-8000-000000000014";
export const FIONA = "10000000-0000-4000-8000-000000000015";
export const CONOR_CLIENT = "10000000-0000-4000-8000-000000000021";

export function buildSeed(now: Date = new Date()): SeedData {
  const { day, dmy, at } = calendar(now);
  const stamp = at(-30);
  const R = <N extends TableName>(defaults: Partial<Row<N>>, items: (Partial<Row<N>> & { id: string })[]) =>
    rowsFor<N>(stamp, AIDAN, defaults, items);

  /* ---------------------------------------------------------------- */
  /* People                                                            */
  /* ---------------------------------------------------------------- */
  const profiles = R<"profiles">(
    { active: true, accessExpiresAt: null, clientId: null, company: null, weeklyHours: 37.5, twoFactor: true, phone: null, team: null, lastSignIn: at(-1, 9, 2) },
    [
      { id: AIDAN, role: "leadership", fullName: "Aidan Murphy", email: "aidan.murphy@rooster.example", title: "Managing Director", team: "Leadership", phone: "+353 1 555 0101" },
      { id: CIAN, role: "employee", fullName: "Cian Doyle", email: "cian.doyle@rooster.example", title: "Producer", team: "Production", phone: "+353 87 555 0102" },
      { id: TOM, role: "freelance", fullName: "Tom Ashworth", email: "tom.ashworth@crew.example", title: "Camera Operator · Freelance", team: null, accessExpiresAt: day(40), twoFactor: false },
      { id: AOIFE, role: "client", fullName: "Aoife Brennan", email: "aoife.brennan@kilbrannagh.example", title: "Marketing Manager", clientId: "cl-kilbrannagh", company: "Kilbrannagh Golf & Country Club", twoFactor: false },
      { id: SINEAD, role: "employee", fullName: "Sinéad Walsh", email: "sinead.walsh@rooster.example", title: "Senior Producer", team: "Production", phone: "+353 87 555 0111" },
      { id: DARRAGH, role: "employee", fullName: "Darragh Kenny", email: "darragh.kenny@rooster.example", title: "Editor", team: "Post", phone: "+353 87 555 0112" },
      { id: ORLA, role: "employee", fullName: "Orla Hegarty", email: "orla.hegarty@rooster.example", title: "Editor & Colourist", team: "Post", weeklyHours: 30, phone: "+353 87 555 0113" },
      { id: RUAIRI, role: "leadership", fullName: "Ruairí Byrne", email: "ruairi.byrne@rooster.example", title: "Operations & Finance Lead", team: "Leadership", phone: "+353 87 555 0114" },
      { id: FIONA, role: "employee", fullName: "Fiona Clarke", email: "fiona.clarke@rooster.example", title: "Creative Lead", team: "Creative", phone: "+353 87 555 0115" },
      { id: CONOR_CLIENT, role: "client", fullName: "Conor Mulvihill", email: "conor@ballyfanelinks.example", title: "General Manager", clientId: "cl-ballyfane", company: "Ballyfane Links", twoFactor: false, lastSignIn: at(-6, 15) },
    ],
  );

  const staffRates = R<"staffRates">({}, [
    { id: "sr-niamh", userId: AIDAN, dayRate: eur(520) },
    { id: "sr-cian", userId: CIAN, dayRate: eur(340) },
    { id: "sr-sinead", userId: SINEAD, dayRate: eur(380) },
    { id: "sr-darragh", userId: DARRAGH, dayRate: eur(320) },
    { id: "sr-orla", userId: ORLA, dayRate: eur(330) },
    { id: "sr-ruairi", userId: RUAIRI, dayRate: eur(450) },
    { id: "sr-fiona", userId: FIONA, dayRate: eur(400) },
  ]);

  /* ---------------------------------------------------------------- */
  /* Clients and locations                                             */
  /* ---------------------------------------------------------------- */
  const kit = (colours: string[], fonts: string[], handles: string[], dos: string[], donts: string[]): T.BrandKit => ({ colours, fonts, handles, dos, donts });
  const clients = R<"clients">(
    { brands: [], currency: "EUR", paymentTermsDays: 30, accountingId: null, ownerId: AIDAN, website: null, brandKit: null, seasonMonth: null },
    [
      { id: "cl-kilbrannagh", name: "Kilbrannagh Golf & Country Club", kind: "golf", brands: ["Kilbrannagh Golf", "The Glen Bar"], billingAddress: "Kilbrannagh, Roundwood, Co. Wicklow", accountingId: "XRO-C-1001", website: "https://kilbrannagh.example", seasonMonth: 4, brandKit: kit(["#1F3B2D", "#C8A96A", "#F4F1EA"], ["Cormorant Garamond", "Inter"], ["@kilbrannaghgolf"], ["Show the mountains in every hero shot", "Members' names only with consent"], ["No drinking shots on the course", "Never show the old clubhouse"]) },
      { id: "cl-ballyfane", name: "Ballyfane Links", kind: "golf", brands: ["Ballyfane Links"], billingAddress: "Ballyfane, Ballybunion Road, Co. Kerry", accountingId: "XRO-C-1002", website: "https://ballyfanelinks.example", seasonMonth: 5, ownerId: RUAIRI, brandKit: kit(["#0E2A47", "#E9E4D8"], ["Playfair Display"], ["@ballyfanelinks"], ["Lead with the Atlantic"], ["No crowded tee shots"]) },
      { id: "cl-carrigmore", name: "Carrigmore Golf Club", kind: "golf", billingAddress: "Carrigmore, Carrigaline, Co. Cork", accountingId: "XRO-C-1003", seasonMonth: 3 },
      { id: "cl-rathcoole", name: "Rathcoole Castle Golf Resort", kind: "golf", brands: ["Rathcoole Castle", "The Keep Spa"], billingAddress: "Rathcoole Demesne, Co. Kildare", accountingId: "XRO-C-1004", paymentTermsDays: 45, seasonMonth: 5 },
      { id: "cl-dunlewey", name: "Dunlewey Bay Golf Club", kind: "golf", billingAddress: "Dunlewey Bay, Gweedore, Co. Donegal", accountingId: "XRO-C-1005", seasonMonth: 6 },
      { id: "cl-ashgrove", name: "Ashgrove Park Golf Club", kind: "golf", billingAddress: "Ashgrove, Trim Road, Co. Meath", seasonMonth: 4 },
      { id: "cl-glenmara", name: "Glenmara Hotel & Spa", kind: "hospitality", brands: ["Glenmara Hotel", "Glenmara Spa"], billingAddress: "Glenmara, Oughterard, Co. Galway", accountingId: "XRO-C-1007", ownerId: RUAIRI },
      { id: "cl-harbour", name: "The Harbour House Hotel", kind: "hospitality", billingAddress: "Pier Road, Kinsale, Co. Cork", accountingId: "XRO-C-1008", paymentTermsDays: 14 },
      { id: "cl-leinster-classic", name: "Leinster Coastal Classic", kind: "sports", billingAddress: "Seafront, Bray, Co. Wicklow", accountingId: "XRO-C-1009" },
      { id: "cl-strand", name: "Strandhill Links Lodge", kind: "hospitality", billingAddress: "Strandhill, Co. Sligo", currency: "EUR" },
      { id: "cl-ardglass", name: "Ardmore Head Golf Club", kind: "golf", billingAddress: "Ardmore Head, Co. Down", currency: "GBP", accountingId: "XRO-C-1011", seasonMonth: 5 },
    ],
  );

  const contacts = R<"contacts">({ jobTitle: null, phone: null }, [
    { id: "co-aoife", name: "Aoife Brennan", clientId: "cl-kilbrannagh", company: "Kilbrannagh Golf & Country Club", jobTitle: "Marketing Manager", email: "aoife.brennan@kilbrannagh.example", phone: "+353 87 555 0201", kind: "client" },
    { id: "co-declan", name: "Declan Hughes", clientId: "cl-kilbrannagh", company: "Kilbrannagh Golf & Country Club", jobTitle: "Head Professional", email: "pro@kilbrannagh.example", phone: "+353 87 555 0202", kind: "client" },
    { id: "co-conor", name: "Conor Mulvihill", clientId: "cl-ballyfane", company: "Ballyfane Links", jobTitle: "General Manager", email: "conor@ballyfanelinks.example", phone: "+353 66 555 0203", kind: "client" },
    { id: "co-grace", name: "Grace O'Halloran", clientId: "cl-carrigmore", company: "Carrigmore Golf Club", jobTitle: "Club Secretary", email: "secretary@carrigmore.example", kind: "client" },
    { id: "co-marcus", name: "Marcus Delaney", clientId: "cl-rathcoole", company: "Rathcoole Castle Golf Resort", jobTitle: "Director of Marketing", email: "marcus.delaney@rathcoole.example", phone: "+353 45 555 0204", kind: "client" },
    { id: "co-brona", name: "Bróna Gillespie", clientId: "cl-dunlewey", company: "Dunlewey Bay Golf Club", jobTitle: "Manager", email: "brona@dunleweybay.example", kind: "client" },
    { id: "co-paul", name: "Paul Reddan", clientId: "cl-ashgrove", company: "Ashgrove Park Golf Club", jobTitle: "Captain", email: "captain@ashgrovepark.example", kind: "client" },
    { id: "co-sorcha", name: "Sorcha Lane", clientId: "cl-glenmara", company: "Glenmara Hotel & Spa", jobTitle: "Brand Manager", email: "sorcha.lane@glenmara.example", kind: "client" },
    { id: "co-matt", name: "Matt Kiernan", clientId: "cl-harbour", company: "The Harbour House Hotel", jobTitle: "Owner", email: "matt@harbourhouse.example", phone: "+353 21 555 0205", kind: "client" },
    { id: "co-jenny", name: "Jenny Talbot", clientId: "cl-leinster-classic", company: "Leinster Coastal Classic", jobTitle: "Event Director", email: "jenny@coastalclassic.example", kind: "client" },
    { id: "co-venue-bray", name: "Bray Seafront Events Office", clientId: null, company: "Bray Municipal District", jobTitle: "Events officer", email: "events@bray.example", kind: "venue" },
    { id: "co-cinehire", name: "Lisa Hand", clientId: null, company: "CineHire Dublin", jobTitle: "Bookings", email: "bookings@cinehire.example", phone: "+353 1 555 0300", kind: "supplier" },
    { id: "co-agency", name: "Tara Whelan", clientId: null, company: "Fairway Media Agency", jobTitle: "Account Director", email: "tara@fairwaymedia.example", kind: "agency" },
  ]);

  const locations = R<"locations">(
    { contactName: null, contactPhone: null, parking: null, reportTo: null, rules: null, permitNeeded: false, what3words: null, nearestAe: null, notes: null },
    [
      { id: "lo-kilbrannagh", name: "Kilbrannagh Golf & Country Club", kind: "golf_club", address: "Kilbrannagh, Roundwood, Co. Wicklow A98 X2K4", lat: 53.0571, lng: -6.2242, contactName: "Declan Hughes (Head Professional)", contactPhone: "+353 87 555 0202", parking: "Far end of the members' car park; unit base behind the maintenance shed.", reportTo: "Pro shop", rules: "Collared shirts, no denim. Buggies on paths near greens. Members have priority.", what3words: "///fairway.misty.lantern", nearestAe: "St Columcille's Hospital, Loughlinstown (35 min)", notes: "Mobile signal weak on the back nine." },
      { id: "lo-ballyfane", name: "Ballyfane Links", kind: "golf_club", address: "Ballyfane, Ballybunion Road, Co. Kerry V31 F6P2", lat: 52.5106, lng: -9.6731, contactName: "Conor Mulvihill", contactPhone: "+353 66 555 0203", parking: "Visitors' car park by the starter's hut.", reportTo: "Starter's hut", rules: "Links etiquette: no vehicles on the dunes. Drone only with the club's written OK.", permitNeeded: true, what3words: "///dunes.salty.anchor", nearestAe: "University Hospital Kerry, Tralee (40 min)" },
      { id: "lo-carrigmore", name: "Carrigmore Golf Club", kind: "golf_club", address: "Carrigmore, Carrigaline, Co. Cork", lat: 51.8127, lng: -8.3986, reportTo: "Clubhouse reception" },
      { id: "lo-rathcoole", name: "Rathcoole Castle Golf Resort", kind: "golf_club", address: "Rathcoole Demesne, Co. Kildare", lat: 53.2817, lng: -6.4703, reportTo: "Castle reception", contactName: "Marcus Delaney", contactPhone: "+353 45 555 0204" },
      { id: "lo-dunlewey", name: "Dunlewey Bay Golf Club", kind: "golf_club", address: "Dunlewey Bay, Gweedore, Co. Donegal", lat: 55.0233, lng: -8.2986, reportTo: "Clubhouse", parking: "Gravel car park by the first tee.", nearestAe: "Letterkenny University Hospital (55 min)" },
      { id: "lo-ashgrove", name: "Ashgrove Park Golf Club", kind: "golf_club", address: "Ashgrove, Trim Road, Co. Meath", lat: 53.5552, lng: -6.7912 },
      { id: "lo-glenmara", name: "Glenmara Hotel & Spa", kind: "hotel", address: "Glenmara, Oughterard, Co. Galway", lat: 53.4278, lng: -9.3211, reportTo: "Front desk" },
      { id: "lo-harbour", name: "The Harbour House Hotel", kind: "hotel", address: "Pier Road, Kinsale, Co. Cork", lat: 51.7046, lng: -8.5205, reportTo: "Matt Kiernan, restaurant" },
      { id: "lo-bray", name: "Bray seafront", kind: "outdoor", address: "Strand Road, Bray, Co. Wicklow", lat: 53.2005, lng: -6.0959, permitNeeded: true, reportTo: "Event HQ tent by the bandstand", contactName: "Bray Seafront Events Office", nearestAe: "St Columcille's Hospital, Loughlinstown (15 min)" },
    ],
  );

  /* ---------------------------------------------------------------- */
  /* Packages                                                          */
  /* ---------------------------------------------------------------- */
  const pd = (title: string, platform: string, aspect: string, durationSec: number, count: number): T.PackageDeliverable => ({ title, platform, aspect, durationSec, count });
  const packages = R<"packages">({ extras: [] }, [
    { id: "pk-golf-birdie", template: "golf", tier: "birdie", name: "Birdie", positioning: "Entry: a social content refresh", shootDays: 1, crewRoles: ["Shooter/editor", "Producer"], deliverables: [pd("Social cut-down", "Instagram", "9:16", 20, 6)], formats: ["9:16"], reviewRounds: 1, turnaroundDays: 10, extras: ["Library music"] },
    { id: "pk-golf-eagle", template: "golf", tier: "eagle", name: "Eagle", positioning: "Mid: full season launch", shootDays: 2, crewRoles: ["Director of photography", "Camera assistant", "Drone pilot", "Producer"], deliverables: [pd("Hero film", "YouTube", "16:9", 75, 1), pd("Social cut-down", "Instagram", "9:16", 20, 8), pd("Square cut-down", "Facebook", "1:1", 20, 4)], formats: ["9:16", "1:1"], reviewRounds: 2, turnaroundDays: 15, extras: ["Drone: signature holes", "30 stills selects", "1 interview", "Library music"] },
    { id: "pk-golf-albatross", template: "golf", tier: "albatross", name: "Albatross", positioning: "Premium: flagship brand campaign", shootDays: 3, crewRoles: ["Director", "Director of photography", "Camera assistant", "Drone pilot", "Photographer", "Sound recordist", "Producer"], deliverables: [pd("Hero film", "Website", "16:9", 150, 1), pd("Teaser", "Instagram", "9:16", 30, 1), pd("Social cut-down", "Instagram", "9:16", 20, 12), pd("Square cut-down", "Facebook", "1:1", 20, 5), pd("Course flyover", "YouTube", "16:9", 240, 1)], formats: ["9:16", "1:1", "16:9"], reviewRounds: 3, turnaroundDays: 20, extras: ["Full 18-hole flyover", "80 stills selects", "Up to 3 interviews", "Premium music licence", "Seasonal revisit"] },
    { id: "pk-sports-birdie", template: "sports_event", tier: "birdie", name: "Matchday", positioning: "Same-day social highlights", shootDays: 1, crewRoles: ["Shooter/editor", "Producer"], deliverables: [pd("Highlights reel", "Instagram", "9:16", 30, 4)], formats: ["9:16"], reviewRounds: 1, turnaroundDays: 2 },
    { id: "pk-sports-eagle", template: "sports_event", tier: "eagle", name: "Tournament", positioning: "Full event coverage", shootDays: 2, crewRoles: ["Camera operator", "Camera operator", "Drone pilot", "Sound recordist", "Producer"], deliverables: [pd("Highlights film", "YouTube", "16:9", 120, 1), pd("Social highlights", "Instagram", "9:16", 30, 10)], formats: ["9:16", "16:9"], reviewRounds: 2, turnaroundDays: 5 },
    { id: "pk-sports-albatross", template: "sports_event", tier: "albatross", name: "Season", positioning: "Season-long series", shootDays: 4, crewRoles: ["Director", "Camera operator", "Camera operator", "Drone pilot", "Sound recordist", "Photographer", "Producer"], deliverables: [pd("Episode", "YouTube", "16:9", 300, 4), pd("Social highlights", "Instagram", "9:16", 30, 24)], formats: ["9:16", "1:1", "16:9"], reviewRounds: 2, turnaroundDays: 7 },
    { id: "pk-hosp-birdie", template: "hospitality", tier: "birdie", name: "Showcase", positioning: "A fresh set of social posts", shootDays: 1, crewRoles: ["Shooter/editor", "Producer"], deliverables: [pd("Social reel", "Instagram", "9:16", 20, 6)], formats: ["9:16"], reviewRounds: 1, turnaroundDays: 10 },
    { id: "pk-hosp-eagle", template: "hospitality", tier: "eagle", name: "Signature", positioning: "Season campaign", shootDays: 2, crewRoles: ["Director of photography", "Camera assistant", "Photographer", "Producer"], deliverables: [pd("Brand film", "Website", "16:9", 90, 1), pd("Social reel", "Instagram", "9:16", 20, 10)], formats: ["9:16", "16:9"], reviewRounds: 2, turnaroundDays: 15 },
    { id: "pk-hosp-albatross", template: "hospitality", tier: "albatross", name: "Flagship", positioning: "Flagship brand campaign", shootDays: 3, crewRoles: ["Director", "Director of photography", "Camera assistant", "Drone pilot", "Photographer", "Hair & make-up", "Producer"], deliverables: [pd("Brand film", "Website", "16:9", 150, 1), pd("Teaser", "Instagram", "9:16", 30, 1), pd("Social reel", "Instagram", "9:16", 20, 16)], formats: ["9:16", "1:1", "16:9"], reviewRounds: 3, turnaroundDays: 20 },
  ]);
  const packagePrices = R<"packagePrices">({}, [
    { id: "pp-1", packageId: "pk-golf-birdie", price: eur(5400) },
    { id: "pp-2", packageId: "pk-golf-eagle", price: eur(14500) },
    { id: "pp-3", packageId: "pk-golf-albatross", price: eur(29500) },
    { id: "pp-4", packageId: "pk-sports-birdie", price: eur(3800) },
    { id: "pp-5", packageId: "pk-sports-eagle", price: eur(11000) },
    { id: "pp-6", packageId: "pk-sports-albatross", price: eur(26000) },
    { id: "pp-7", packageId: "pk-hosp-birdie", price: eur(4900) },
    { id: "pp-8", packageId: "pk-hosp-eagle", price: eur(12500) },
    { id: "pp-9", packageId: "pk-hosp-albatross", price: eur(24000) },
  ]);

  const rateCard = R<"rateCard">({ active: true }, [
    { id: "rc-producer", item: "Producer", category: "crew", unit: "day", cost: eur(340), sell: eur(550) },
    { id: "rc-director", item: "Director", category: "crew", unit: "day", cost: eur(1000), sell: eur(1400) },
    { id: "rc-dp", item: "Director of photography", category: "crew", unit: "day", cost: eur(900), sell: eur(1250) },
    { id: "rc-camop", item: "Camera operator", category: "crew", unit: "day", cost: eur(620), sell: eur(850) },
    { id: "rc-ac", item: "Camera assistant", category: "crew", unit: "day", cost: eur(340), sell: eur(480) },
    { id: "rc-drone", item: "Drone pilot (with drone)", category: "crew", unit: "day", cost: eur(700), sell: eur(1000) },
    { id: "rc-sound", item: "Sound recordist", category: "crew", unit: "day", cost: eur(460), sell: eur(650) },
    { id: "rc-photo", item: "Photographer", category: "crew", unit: "day", cost: eur(580), sell: eur(800) },
    { id: "rc-shooter", item: "Shooter/editor", category: "crew", unit: "day", cost: eur(520), sell: eur(750) },
    { id: "rc-hmu", item: "Hair & make-up", category: "crew", unit: "day", cost: eur(400), sell: eur(550) },
    { id: "rc-camkit", item: "Cinema camera package", category: "kit", unit: "day", cost: eur(350), sell: eur(550) },
    { id: "rc-lighting", item: "Lighting package", category: "kit", unit: "day", cost: eur(220), sell: eur(350) },
    { id: "rc-gimbal", item: "Gimbal and slider", category: "kit", unit: "day", cost: eur(80), sell: eur(150) },
    { id: "rc-edit", item: "Editor", category: "post", unit: "day", cost: eur(330), sell: eur(600) },
    { id: "rc-grade", item: "Colour grade", category: "post", unit: "day", cost: eur(450), sell: eur(750) },
    { id: "rc-mix", item: "Sound mix", category: "post", unit: "day", cost: eur(400), sell: eur(650) },
    { id: "rc-captions", item: "Captions and subtitles", category: "post", unit: "deliverable", cost: eur(15), sell: eur(45) },
    { id: "rc-music-lib", item: "Library music licence", category: "licence", unit: "track", cost: eur(120), sell: eur(250) },
    { id: "rc-music-prem", item: "Premium music licence", category: "licence", unit: "track", cost: eur(900), sell: eur(1500) },
    { id: "rc-mileage", item: "Mileage", category: "travel", unit: "mile", cost: eur(0.42), sell: eur(0.6) },
    { id: "rc-hotel", item: "Hotel night", category: "travel", unit: "night", cost: eur(140), sell: eur(170) },
  ]);

  /* ---------------------------------------------------------------- */
  /* Projects                                                          */
  /* ---------------------------------------------------------------- */
  const projects = R<"projects">(
    { summary: null, driveUrl: null, frameioUrl: null, mondayId: null, reviewRounds: 2, rainLimitPct: 60, windLimitMph: 20, locationId: null, archivedAt: null },
    [
      { id: "pr-kil-summer", code: "M26-4821", name: "Kilbrannagh · Summer membership film", clientId: "cl-kilbrannagh", template: "golf", tier: "eagle", producerId: CIAN, stage: "shoot_week", health: "at_risk", startDate: day(-24), endDate: day(21), nextMilestone: `Shoot day on ${dmy(2)}`, locationId: "lo-kilbrannagh", summary: "Season launch film and social series to drive summer memberships.", driveUrl: "https://drive.google.com/drive/folders/kil-summer", frameioUrl: "https://app.frame.io/projects/kil-summer", mondayId: "4412001" },
      { id: "pr-kil-clubhouse", code: "M26-3157", name: "Kilbrannagh · Clubhouse reopening reels", clientId: "cl-kilbrannagh", template: "golf", tier: "birdie", producerId: CIAN, stage: "post", health: "on_track", startDate: day(-40), endDate: day(6), nextMilestone: "Your feedback on cut 2", locationId: "lo-kilbrannagh", reviewRounds: 1, driveUrl: "https://drive.google.com/drive/folders/kil-clubhouse", frameioUrl: "https://app.frame.io/projects/kil-clubhouse" },
      { id: "pr-kil-autumn", code: "M26-2096", name: "Kilbrannagh · Autumn open highlights", clientId: "cl-kilbrannagh", template: "golf", tier: "birdie", producerId: SINEAD, stage: "wrapped", health: "on_track", startDate: day(-95), endDate: day(-52), nextMilestone: "Complete", locationId: "lo-kilbrannagh", reviewRounds: 1 },
      { id: "pr-ballyfane", code: "M26-7340", name: "Ballyfane Links · Championship course tour", clientId: "cl-ballyfane", template: "golf", tier: "albatross", producerId: SINEAD, stage: "pre_production", health: "on_track", startDate: day(-10), endDate: day(38), nextMilestone: "Recce on site", locationId: "lo-ballyfane", reviewRounds: 3, windLimitMph: 18, driveUrl: "https://drive.google.com/drive/folders/ballyfane" },
      { id: "pr-carrigmore", code: "M26-5612", name: "Carrigmore · New members' social series", clientId: "cl-carrigmore", template: "golf", tier: "birdie", producerId: CIAN, stage: "estimate_sent", health: "on_track", startDate: day(4), endDate: day(50), nextMilestone: "Estimate approval", locationId: "lo-carrigmore", reviewRounds: 1 },
      { id: "pr-rathcoole", code: "M26-1874", name: "Rathcoole Castle · Resort hero film", clientId: "cl-rathcoole", template: "golf", tier: "albatross", producerId: SINEAD, stage: "post", health: "off_track", startDate: day(-48), endDate: day(3), nextMilestone: "Grade and sound mix", locationId: "lo-rathcoole", reviewRounds: 3, frameioUrl: "https://app.frame.io/projects/rathcoole" },
      { id: "pr-dunlewey", code: "M26-6203", name: "Dunlewey Bay · Winter golf breaks", clientId: "cl-dunlewey", template: "golf", tier: "eagle", producerId: CIAN, stage: "pre_production", health: "on_track", startDate: day(-6), endDate: day(30), nextMilestone: "Deck sign-off", locationId: "lo-dunlewey" },
      { id: "pr-ashgrove", code: "M26-9415", name: "Ashgrove Park · Pro-am", clientId: "cl-ashgrove", template: "golf", tier: "eagle", producerId: AIDAN, stage: "lead", health: "on_track", startDate: day(20), endDate: day(60), nextMilestone: "Discovery call", locationId: "lo-ashgrove" },
      { id: "pr-glenmara", code: "M26-2768", name: "Glenmara · Spa season campaign", clientId: "cl-glenmara", template: "hospitality", tier: "eagle", producerId: SINEAD, stage: "delivered", health: "on_track", startDate: day(-70), endDate: day(-5), nextMilestone: "Final invoice", locationId: "lo-glenmara" },
      { id: "pr-harbour", code: "M26-8059", name: "Harbour House · Christmas dining reels", clientId: "cl-harbour", template: "hospitality", tier: "birdie", producerId: CIAN, stage: "post", health: "at_risk", startDate: day(-21), endDate: day(5), nextMilestone: "Client review", locationId: "lo-harbour", reviewRounds: 1, frameioUrl: "https://app.frame.io/projects/harbour-xmas" },
      { id: "pr-leinster", code: "M26-4387", name: "Leinster Coastal Classic · Race day coverage", clientId: "cl-leinster-classic", template: "sports_event", tier: "eagle", producerId: CIAN, stage: "shoot_week", health: "on_track", startDate: day(-14), endDate: day(18), nextMilestone: `Race day on ${dmy(4)}`, locationId: "lo-bray" },
      { id: "pr-glenmara-spring", code: "M26-1529", name: "Glenmara · Spring weddings film", clientId: "cl-glenmara", template: "hospitality", tier: "birdie", producerId: SINEAD, stage: "wrapped", health: "on_track", startDate: day(-160), endDate: day(-120), nextMilestone: "Complete", locationId: "lo-glenmara", reviewRounds: 1 },
    ],
  );

  // Line-item budgets (the project Budget tab) for four projects. Their financials
  // come from the sheet, so the dashboards and the sheet agree.
  type SeedLine = [section: T.BudgetSection, description: string, units: number, unitLabel: string, time: number, timeLabel: string, rate: number | null, estimate: number | null, actual: number, notes?: string];
  const sheets: Record<string, { agreed: number; lines: SeedLine[] }> = {
    "pr-rathcoole": {
      agreed: 28500,
      lines: [
        ["pre_production", "Producer (prep)", 1, "crew", 4, "days", 340, null, 1360],
        ["pre_production", "Recce and shot list", 1, "crew", 1, "days", 900, null, 900],
        ["production", "Director", 1, "crew", 3, "days", 1000, null, 3000],
        ["production", "Director of photography", 1, "crew", 3, "days", 900, null, 2700],
        ["production", "Camera assistant", 1, "crew", 3, "days", 340, null, 1360, "Extra half day for the castle interiors"],
        ["production", "Drone pilot (with drone)", 1, "crew", 2, "days", 700, null, 2450, "Weather day added"],
        ["production", "Sound recordist", 1, "crew", 3, "days", 460, null, 1380],
        ["production", "Photographer", 1, "crew", 2, "days", 580, null, 1160],
        ["production", "Meals and craft service", 1, "allow", 3, "days", 150, null, 520],
        ["talent", "Featured talent (golfers)", 3, "talent", 1, "days", 350, null, 1050],
        ["equipment", "Cinema camera package", 1, "kit", 3, "days", 350, null, 1400],
        ["equipment", "Lighting package", 1, "kit", 3, "days", 220, null, 880],
        ["equipment", "Gimbal and slider", 1, "kit", 3, "days", 80, null, 240],
        ["post", "Editor", 1, "crew", 10, "days", 330, null, 5610, "Three extra rounds of changes"],
        ["post", "Colour grade", 1, "crew", 2, "days", 450, null, 1350],
        ["post", "Sound mix", 1, "crew", 1, "days", 400, null, 800],
        ["post", "Captions and subtitles", 19, "videos", 1, "each", 15, null, 285],
        ["travel", "Hotel nights", 4, "rooms", 2, "nights", 140, null, 1260],
        ["travel", "Mileage", 2, "vehicles", 280, "miles", 0.42, null, 235],
        ["licence", "Premium music licence", 1, "track", 1, "each", 900, null, 1200],
      ],
    },
    "pr-kil-summer": {
      agreed: 18500,
      lines: [
        ["pre_production", "Producer (prep)", 1, "crew", 3, "days", 340, null, 1020],
        ["production", "Director of photography", 1, "crew", 2, "days", 900, null, 900],
        ["production", "Camera assistant", 1, "crew", 2, "days", 340, null, 340],
        ["production", "Drone pilot (with drone)", 1, "crew", 2, "days", 700, null, 700],
        ["production", "Producer (shoot)", 1, "crew", 2, "days", 340, null, 340],
        ["production", "Sound recordist", 1, "crew", 2, "days", 460, null, 460],
        ["talent", "Members as talent (club vouchers)", 1, "allow", 1, "each", null, 600, 0],
        ["production", "Meals and craft service", 1, "allow", 2, "days", 120, null, 0],
        ["equipment", "Cinema camera package", 1, "kit", 2, "days", 350, null, 350],
        ["equipment", "Gimbal and slider", 1, "kit", 2, "days", 80, null, 0],
        ["post", "Editor", 1, "crew", 8, "days", 330, null, 0],
        ["post", "Colour grade", 1, "crew", 1, "days", 450, null, 0],
        ["post", "Sound mix", 1, "crew", 1, "days", 400, null, 0],
        ["post", "Captions and subtitles", 13, "videos", 1, "each", 15, null, 0],
        ["travel", "Mileage", 1, "vehicle", 160, "miles", 0.42, null, 70],
        ["travel", "Hotel nights", 2, "rooms", 1, "nights", 140, null, 280],
        ["licence", "Library music licence", 2, "tracks", 1, "each", 120, null, 0],
      ],
    },
    "pr-leinster": {
      agreed: 22500,
      lines: [
        ["pre_production", "Producer (prep)", 1, "crew", 4, "days", 340, null, 1360],
        ["production", "Camera operator", 3, "crew", 2, "days", 620, null, 1860],
        ["production", "Camera assistant", 2, "crew", 2, "days", 340, null, 680],
        ["production", "Drone pilot (with drone)", 1, "crew", 2, "days", 700, null, 700],
        ["production", "Sound recordist", 1, "crew", 2, "days", 460, null, 460],
        ["production", "Producer (race days)", 1, "crew", 2, "days", 340, null, 340],
        ["talent", "Race access and permits", 1, "allow", 1, "each", null, 650, 650],
        ["equipment", "Cinema camera package", 2, "kits", 2, "days", 350, null, 700],
        ["post", "Same-day editor", 1, "crew", 2, "days", 520, null, 0],
        ["post", "Editor", 1, "crew", 8, "days", 330, null, 0],
        ["post", "Motion graphics (results and sponsors)", 1, "crew", 3, "days", 450, null, 0],
        ["post", "Sound mix", 1, "crew", 1, "days", 400, null, 0],
        ["travel", "Hotel nights", 3, "rooms", 2, "nights", 140, null, 0],
      ],
    },
    "pr-harbour": {
      agreed: 8900,
      lines: [
        ["pre_production", "Producer (prep)", 1, "crew", 2, "days", 340, null, 680],
        ["production", "Shooter/editor", 1, "crew", 1, "days", 520, null, 520],
        ["production", "Food stylist", 1, "crew", 1, "days", 450, null, 600, "Booked a senior stylist"],
        ["production", "Hair & make-up", 1, "crew", 1, "days", 400, null, 400],
        ["talent", "Restaurant buy-out (shoot morning)", 1, "allow", 1, "each", null, 900, 900],
        ["equipment", "Lighting package", 1, "kit", 1, "days", 220, null, 220],
        ["post", "Editor", 1, "crew", 6, "days", 330, null, 2640, "Extra cut-downs"],
        ["post", "Captions and subtitles", 6, "videos", 1, "each", 15, null, 90],
        ["licence", "Library music licence", 3, "tracks", 1, "each", 120, null, 360],
      ],
    },
  };
  const budgetLines = R<"budgetLines">(
    { notes: null, final: null },
    Object.entries(sheets).flatMap(([projectId, sheet], p) =>
      sheet.lines.map(([category, description, units, unitLabel, time, timeLabel, rate, estimate, actual, notes], i) => ({
        id: `bl-${p + 1}-${i + 1}`,
        projectId,
        category,
        description,
        units,
        unitLabel,
        time,
        timeLabel,
        rate: rate === null ? null : eur(rate),
        estimate: rate === null ? eur(estimate ?? 0) : { amountCents: lineEstimateCents(units, time, Math.round(rate * 100)), currency: "EUR" as const },
        actual: eur(actual),
        sortOrder: (i + 1) * 10,
        notes: notes ?? null,
      })),
    ),
  );
  const fromSheet = (projectId: string) => {
    const lines = budgetLines.filter((row) => row.projectId === projectId);
    const subtotal = lines.reduce((sum, row) => sum + row.estimate.amountCents, 0);
    const feePct = feeToMatch(subtotal, DEFAULT_INSURANCE_PCT, Math.round(sheets[projectId].agreed * 100)) ?? DEFAULT_FEE_PCT;
    return { feePct, insurancePct: DEFAULT_INSURANCE_PCT, ...financialsFromSheet(sheetTotals(lines, feePct, DEFAULT_INSURANCE_PCT, "EUR")) };
  };

  const projectFinancials = R<"projectFinancials">({ feePct: null, insurancePct: null }, [
    { id: "pf-1", projectId: "pr-kil-summer", ...fromSheet("pr-kil-summer") },
    { id: "pf-2", projectId: "pr-kil-clubhouse", budget: eur(6200), actualCost: eur(3650), forecastCost: eur(4050) },
    { id: "pf-3", projectId: "pr-kil-autumn", budget: eur(5400), actualCost: eur(3510), forecastCost: eur(3510) },
    { id: "pf-4", projectId: "pr-ballyfane", budget: eur(32000), actualCost: eur(2400), forecastCost: eur(21500) },
    { id: "pf-5", projectId: "pr-carrigmore", budget: eur(7800), actualCost: eur(0), forecastCost: eur(5100) },
    { id: "pf-6", projectId: "pr-rathcoole", ...fromSheet("pr-rathcoole") },
    { id: "pf-7", projectId: "pr-dunlewey", budget: eur(14200), actualCost: eur(950), forecastCost: eur(9400) },
    { id: "pf-8", projectId: "pr-glenmara", budget: eur(16800), actualCost: eur(10750), forecastCost: eur(10750) },
    { id: "pf-9", projectId: "pr-harbour", ...fromSheet("pr-harbour") },
    { id: "pf-10", projectId: "pr-leinster", ...fromSheet("pr-leinster") },
    { id: "pf-11", projectId: "pr-glenmara-spring", budget: eur(12400), actualCost: eur(8030), forecastCost: eur(8030) },
    { id: "pf-12", projectId: "pr-ashgrove", budget: eur(12000), actualCost: eur(0), forecastCost: eur(8200) },
  ]);

  /* ---------------------------------------------------------------- */
  /* Tasks                                                             */
  /* ---------------------------------------------------------------- */
  const tasks = R<"tasks">(
    { phase: "pre_production", start: null, priority: "normal", parentId: null, dependsOn: null, notes: null, lastConfirmedAt: null, snoozedUntil: null, mondayId: null, status: "todo" },
    [
      { id: "t-1", title: "Confirm backup date with Kilbrannagh", projectId: "pr-kil-summer", phase: "production", assigneeId: CIAN, start: day(-2), due: day(0), status: "in_progress", priority: "high", lastConfirmedAt: at(-1) },
      { id: "t-2", title: "Send call sheet for summer film shoot", projectId: "pr-kil-summer", phase: "production", assigneeId: CIAN, start: day(-1), due: day(1), priority: "high", dependsOn: "t-1" },
      { id: "t-3", title: "Turn client comments on cut 2 into edit notes", projectId: "pr-kil-clubhouse", phase: "post", assigneeId: CIAN, start: day(-3), due: day(-2), priority: "high" },
      { id: "t-4", title: "Book drone operator for race day", projectId: "pr-leinster", phase: "pre_production", assigneeId: CIAN, start: day(-6), due: day(-1), status: "blocked", priority: "high", notes: "Gráinne pencilled; waiting on the seafront drone permit." },
      { id: "t-5", title: "Shot list for finish-line coverage", projectId: "pr-leinster", phase: "pre_production", assigneeId: CIAN, start: day(-1), due: day(2), status: "in_progress" },
      { id: "t-6", title: "Chase music licence for dining reels", projectId: "pr-harbour", phase: "post", assigneeId: CIAN, start: day(-10), due: day(-4), lastConfirmedAt: at(-12) },
      { id: "t-7", title: "Draft deck for Dunlewey winter breaks", projectId: "pr-dunlewey", assigneeId: CIAN, start: day(-4), due: day(3), status: "in_progress" },
      { id: "t-8", title: "Follow up on Carrigmore estimate", projectId: "pr-carrigmore", assigneeId: CIAN, due: day(5), priority: "low" },
      { id: "t-9", title: "Upload clubhouse selects to Frame.io", projectId: "pr-kil-clubhouse", phase: "post", assigneeId: CIAN, start: day(-9), due: day(-6), status: "done" },
      { id: "t-10", title: "Recce Ballyfane 17th and 18th", projectId: "pr-ballyfane", assigneeId: SINEAD, start: day(1), due: day(2) },
      { id: "t-11", title: "Grade Rathcoole hero film", projectId: "pr-rathcoole", phase: "post", assigneeId: ORLA, start: day(-5), due: day(-1), status: "in_progress", priority: "high" },
      { id: "t-12", title: "Sound mix Rathcoole hero film", projectId: "pr-rathcoole", phase: "post", assigneeId: ORLA, start: day(0), due: day(2), priority: "high", dependsOn: "t-11" },
      { id: "t-13", title: "Cut 1 of dining reels", projectId: "pr-harbour", phase: "post", assigneeId: DARRAGH, start: day(-4), due: day(1), status: "in_progress" },
      { id: "t-14", title: "Pull Glenmara stills for case study", projectId: "pr-glenmara", phase: "delivery", assigneeId: ORLA, due: day(6), priority: "low" },
      { id: "t-15", title: "Lock kit list for summer film", projectId: "pr-kil-summer", phase: "pre_production", assigneeId: CIAN, start: day(-5), due: day(-3), status: "done" },
      { id: "t-16", title: "Confirm interview with head professional", projectId: "pr-kil-summer", phase: "pre_production", assigneeId: CIAN, start: day(-4), due: day(-1), status: "done" },
      { id: "t-17", title: "Prep Frame.io folders for summer film", projectId: "pr-kil-summer", phase: "post", assigneeId: DARRAGH, start: day(3), due: day(4) },
      { id: "t-18", title: "Assembly edit: summer film", projectId: "pr-kil-summer", phase: "post", assigneeId: DARRAGH, start: day(5), due: day(10), dependsOn: "t-17" },
      { id: "t-19", title: "Client review round 1: summer film", projectId: "pr-kil-summer", phase: "post", assigneeId: CIAN, start: day(11), due: day(14), dependsOn: "t-18" },
      { id: "t-20", title: "Deliver final files: summer film", projectId: "pr-kil-summer", phase: "delivery", assigneeId: DARRAGH, start: day(18), due: day(21), dependsOn: "t-19" },
      { id: "t-21", title: "Concept routes for Ballyfane", projectId: "pr-ballyfane", assigneeId: FIONA, start: day(-8), due: day(-3), status: "done" },
      { id: "t-22", title: "Drone permission letter from Ballyfane", projectId: "pr-ballyfane", assigneeId: SINEAD, start: day(-2), due: day(4), status: "in_progress" },
      { id: "t-23", title: "Crew search: Ballyfane shoot", projectId: "pr-ballyfane", assigneeId: SINEAD, start: day(0), due: day(5) },
      { id: "t-24", title: "Edit hero cut-downs 9:16", projectId: "pr-rathcoole", phase: "post", assigneeId: DARRAGH, start: day(-6), due: day(3), status: "in_progress", lastConfirmedAt: at(-9) },
      { id: "t-25", title: "Same-day highlights template", projectId: "pr-leinster", phase: "post", assigneeId: DARRAGH, start: day(1), due: day(3) },
      { id: "t-26", title: "Write Dunlewey brief questions", projectId: "pr-dunlewey", assigneeId: FIONA, due: day(-8), status: "in_progress", lastConfirmedAt: at(-11) },
      { id: "t-27", title: "Case study draft: Glenmara spa", projectId: "pr-glenmara", phase: "delivery", assigneeId: FIONA, due: day(8) },
      { id: "t-28", title: "Captions for clubhouse reels", projectId: "pr-kil-clubhouse", phase: "post", assigneeId: DARRAGH, due: day(3), parentId: "t-3" },
    ],
  );

  const monday = (() => {
    const d = new Date(`${day(0)}T12:00:00Z`);
    const dow = (d.getUTCDay() + 6) % 7;
    return day(-dow);
  })();
  const checkIns = R<"checkIns">({ snoozedUntil: null, completedAt: null, tasksReviewed: 0, tasksChanged: 0 }, [
    { id: "ci-1", userId: AIDAN, kind: "monday", weekOf: monday, status: "done", completedAt: at(-((new Date(`${day(0)}T12:00:00Z`).getUTCDay() + 6) % 7), 9, 12), tasksReviewed: 6, tasksChanged: 2 },
    { id: "ci-2", userId: SINEAD, kind: "monday", weekOf: monday, status: "done", completedAt: at(-((new Date(`${day(0)}T12:00:00Z`).getUTCDay() + 6) % 7), 9, 40), tasksReviewed: 9, tasksChanged: 4 },
    { id: "ci-3", userId: DARRAGH, kind: "monday", weekOf: monday, status: "done", completedAt: at(-((new Date(`${day(0)}T12:00:00Z`).getUTCDay() + 6) % 7), 10, 5), tasksReviewed: 5, tasksChanged: 1 },
    { id: "ci-4", userId: CIAN, kind: "monday", weekOf: monday, status: "pending" },
    { id: "ci-5", userId: ORLA, kind: "monday", weekOf: monday, status: "pending" },
    { id: "ci-6", userId: FIONA, kind: "monday", weekOf: monday, status: "done", completedAt: at(-((new Date(`${day(0)}T12:00:00Z`).getUTCDay() + 6) % 7), 11, 20), tasksReviewed: 4, tasksChanged: 3 },
  ]);

  /* ---------------------------------------------------------------- */
  /* Shoot days, crew and kit                                          */
  /* ---------------------------------------------------------------- */
  const order = (items: [string, string][]): T.RunningOrderItem[] => items.map(([time, item]) => ({ time, item }));
  const shootDays = R<"shootDays">(
    { dayNumber: 1, firstShot: null, lunch: "12:30", wrapTime: "18:30", outdoor: true, status: "planned", runningOrder: [], notes: null, locationId: null },
    [
      { id: "sd-kil-1", projectId: "pr-kil-summer", date: day(2), backupDate: day(5), location: "Kilbrannagh, Co. Wicklow", locationId: "lo-kilbrannagh", callTime: "06:15", firstShot: "06:45", wrapTime: "19:00", weatherRisk: "poor", callSheet: "draft", status: "confirmed", runningOrder: order([["06:15", "Crew call at the pro shop"], ["06:45", "Sunrise drone: 7th and 12th"], ["08:00", "First tee with Declan Hughes"], ["10:00", "Course tour holes 4–9"], ["12:30", "Lunch"], ["13:30", "Member interviews"], ["15:30", "Clubhouse and terrace"], ["17:30", "Golden hour drone"], ["19:00", "Wrap and offload"]]), notes: "Ground staff cutting greens 06:00–07:30 on the front nine." },
      { id: "sd-kil-2", projectId: "pr-kil-summer", date: day(3), backupDate: day(6), dayNumber: 2, location: "Kilbrannagh, Co. Wicklow", locationId: "lo-kilbrannagh", callTime: "07:30", firstShot: "08:00", weatherRisk: "watch", callSheet: "not_started", runningOrder: order([["07:30", "Crew call"], ["08:00", "Junior academy session"], ["11:00", "Spa and gym details"], ["14:00", "Back nine gimbal walk"]]) },
      { id: "sd-leinster", projectId: "pr-leinster", date: day(4), backupDate: null, location: "Bray seafront, Co. Wicklow", locationId: "lo-bray", callTime: "08:00", firstShot: "09:00", wrapTime: "17:00", weatherRisk: "watch", callSheet: "sent", status: "confirmed", runningOrder: order([["08:00", "Crew call at event HQ"], ["09:00", "Start line"], ["10:30", "Course coverage, two cameras"], ["13:00", "Finish line"], ["15:00", "Podium and interviews"]]) },
      { id: "sd-dunlewey", projectId: "pr-dunlewey", date: day(12), backupDate: day(14), location: "Dunlewey Bay, Co. Donegal", locationId: "lo-dunlewey", callTime: "07:15", weatherRisk: "clear", callSheet: "not_started" },
      { id: "sd-dunlewey-2", projectId: "pr-dunlewey", date: day(13), backupDate: day(15), dayNumber: 2, location: "Dunlewey Bay, Co. Donegal", locationId: "lo-dunlewey", callTime: "07:15", weatherRisk: "clear", callSheet: "not_started" },
      { id: "sd-ballyfane", projectId: "pr-ballyfane", date: day(19), backupDate: day(20), location: "Ballyfane, Co. Kerry", locationId: "lo-ballyfane", callTime: "06:30", weatherRisk: "clear", callSheet: "not_started" },
      { id: "sd-ballyfane-2", projectId: "pr-ballyfane", date: day(21), backupDate: day(22), dayNumber: 2, location: "Ballyfane, Co. Kerry", locationId: "lo-ballyfane", callTime: "06:30", weatherRisk: "clear", callSheet: "not_started" },
      { id: "sd-ballyfane-3", projectId: "pr-ballyfane", date: day(23), backupDate: day(24), dayNumber: 3, location: "Ballyfane, Co. Kerry", locationId: "lo-ballyfane", callTime: "06:30", weatherRisk: "clear", callSheet: "not_started" },
      { id: "sd-harbour", projectId: "pr-harbour", date: day(-12), backupDate: null, location: "Harbour House, Kinsale, Co. Cork", locationId: "lo-harbour", callTime: "09:00", weatherRisk: "clear", callSheet: "sent", status: "wrapped", outdoor: false },
      { id: "sd-glenmara", projectId: "pr-glenmara", date: day(-38), backupDate: null, location: "Glenmara, Co. Galway", locationId: "lo-glenmara", callTime: "07:30", weatherRisk: "clear", callSheet: "sent", status: "wrapped" },
      { id: "sd-kil-autumn", projectId: "pr-kil-autumn", date: day(-62), backupDate: null, location: "Kilbrannagh, Co. Wicklow", locationId: "lo-kilbrannagh", callTime: "07:00", weatherRisk: "clear", callSheet: "sent", status: "wrapped" },
      { id: "sd-rathcoole", projectId: "pr-rathcoole", date: day(-30), backupDate: null, location: "Rathcoole, Co. Kildare", locationId: "lo-rathcoole", callTime: "07:00", weatherRisk: "clear", callSheet: "sent", status: "wrapped" },
      { id: "sd-kil-clubhouse", projectId: "pr-kil-clubhouse", date: day(-20), backupDate: null, location: "Kilbrannagh, Co. Wicklow", locationId: "lo-kilbrannagh", callTime: "08:00", weatherRisk: "clear", callSheet: "sent", status: "wrapped", outdoor: false },
    ],
  );

  const weatherChecks = R<"weatherChecks">({ action: "none" }, [
    { id: "wc-1", shootDayId: "sd-kil-1", checkedAt: at(-1, 6), window: "72h", summary: "Heavy showers from 10:00, gusts to 31 mph", rainPct: 80, windMph: 31, breached: true, recommendation: `Move day 1 to the backup date (${dmy(5)}): rain 80% (limit 60%) and wind 31 mph (drone limit 20 mph).`, action: "alerted" },
    { id: "wc-2", shootDayId: "sd-kil-2", checkedAt: at(-1, 6), window: "72h", summary: "Cloudy, light showers late afternoon", rainPct: 45, windMph: 16, breached: false, recommendation: "Keep the date; move the back nine walk earlier.", action: "none" },
    { id: "wc-3", shootDayId: "sd-leinster", checkedAt: at(0, 6), window: "72h", summary: "Bright spells, breezy on the seafront", rainPct: 25, windMph: 22, breached: true, recommendation: "Wind above the drone limit after 13:00: fly the start line only, keep the date.", action: "kept" },
  ]);

  const callSheets = R<"callSheets">({ notes: null, sentAt: null }, [
    { id: "cs-kil-1", shootDayId: "sd-kil-1", projectId: "pr-kil-summer", version: 1, status: "draft", recipients: 7 },
    { id: "cs-leinster", shootDayId: "sd-leinster", projectId: "pr-leinster", version: 2, status: "sent", sentAt: at(-1, 16), recipients: 6, notes: "v2: drone start-line only, after the weather check." },
    { id: "cs-harbour", shootDayId: "sd-harbour", projectId: "pr-harbour", version: 1, status: "sent", sentAt: at(-14, 17), recipients: 4 },
    { id: "cs-rathcoole", shootDayId: "sd-rathcoole", projectId: "pr-rathcoole", version: 1, status: "sent", sentAt: at(-32, 17), recipients: 8 },
    { id: "cs-glenmara", shootDayId: "sd-glenmara", projectId: "pr-glenmara", version: 1, status: "sent", sentAt: at(-40, 17), recipients: 5 },
    { id: "cs-kil-autumn", shootDayId: "sd-kil-autumn", projectId: "pr-kil-autumn", version: 1, status: "sent", sentAt: at(-64, 17), recipients: 3 },
    { id: "cs-kil-clubhouse", shootDayId: "sd-kil-clubhouse", projectId: "pr-kil-clubhouse", version: 1, status: "sent", sentAt: at(-22, 17), recipients: 3 },
  ]);

  const { crew, crewRates } = buildCrew(stamp, AIDAN, TOM, day(40));

  const B = (id: string, crewId: string, shootDayId: string, projectId: string, role: string, status: T.CrewBooking["status"], holdExpires: string | null = null, backup = false) =>
    ({ id, crewId, shootDayId, projectId, role, status, holdExpires, backup }) as const;
  const crewBookings = R<"crewBookings">({ backup: false }, [
    B("cb-1", "cr-tom", "sd-kil-1", "pr-kil-summer", "Camera operator", "confirmed"),
    B("cb-2", "cr-tom", "sd-kil-2", "pr-kil-summer", "Camera operator", "confirmed"),
    B("cb-3", "cr-tom", "sd-dunlewey", "pr-dunlewey", "Camera operator", "pencil", day(3)),
    B("cb-4", "cr-tom", "sd-ballyfane", "pr-ballyfane", "B camera", "pencil", day(8)),
    B("cb-5", "cr-tom", "sd-rathcoole", "pr-rathcoole", "Camera operator", "confirmed"),
    B("cb-11", "cr-tom", "sd-harbour", "pr-harbour", "Camera operator", "confirmed"),
    B("cb-12", "cr-tom", "sd-glenmara", "pr-glenmara", "B camera", "confirmed"),
    B("cb-13", "cr-tom", "sd-kil-autumn", "pr-kil-autumn", "Camera operator", "confirmed"),
    B("cb-6", "cr-grainne", "sd-kil-1", "pr-kil-summer", "Drone pilot", "confirmed"),
    B("cb-7", "cr-ewan", "sd-kil-1", "pr-kil-summer", "Sound recordist", "pencil", day(1)),
    B("cb-14", "cr-ronan", "sd-kil-1", "pr-kil-summer", "Director of photography", "confirmed"),
    B("cb-15", "cr-maeve", "sd-kil-1", "pr-kil-summer", "Camera assistant", "confirmed"),
    B("cb-16", "cr-ronan", "sd-kil-2", "pr-kil-summer", "Director of photography", "confirmed"),
    B("cb-17", "cr-grainne", "sd-kil-2", "pr-kil-summer", "Drone pilot", "pencil", day(1)),
    B("cb-18", "cr-tom", "sd-kil-1", "pr-kil-summer", "Camera operator", "pencil", day(4), true),
    B("cb-19", "cr-grainne", "sd-kil-1", "pr-kil-summer", "Drone pilot", "pencil", day(4), true),
    B("cb-20", "cr-ronan", "sd-kil-1", "pr-kil-summer", "Director of photography", "pencil", day(4), true),
    B("cb-8", "cr-maeve", "sd-leinster", "pr-leinster", "Camera assistant", "confirmed"),
    B("cb-9", "cr-ewan", "sd-leinster", "pr-leinster", "Sound recordist", "confirmed"),
    B("cb-10", "cr-grainne", "sd-leinster", "pr-leinster", "Drone pilot", "pencil", day(1)),
    B("cb-21", "cr-fionn", "sd-leinster", "pr-leinster", "Camera operator", "confirmed"),
    B("cb-22", "cr-eimear", "sd-leinster", "pr-leinster", "Producer", "confirmed"),
    B("cb-23", "cr-ciara", "sd-dunlewey", "pr-dunlewey", "Shooter/editor", "confirmed"),
    B("cb-24", "cr-diarmuid", "sd-dunlewey", "pr-dunlewey", "Drone pilot", "pencil", day(6)),
    B("cb-25", "cr-cathal", "sd-ballyfane", "pr-ballyfane", "Director of photography", "pencil", day(9)),
    B("cb-26", "cr-killian", "sd-ballyfane", "pr-ballyfane", "Director", "confirmed"),
    B("cb-27", "cr-grainne", "sd-rathcoole", "pr-rathcoole", "Drone pilot", "confirmed"),
    B("cb-28", "cr-ronan", "sd-rathcoole", "pr-rathcoole", "Director of photography", "confirmed"),
    B("cb-29", "cr-siobhan", "sd-rathcoole", "pr-rathcoole", "Photographer", "confirmed"),
    B("cb-30", "cr-roisin", "sd-harbour", "pr-harbour", "Drone pilot", "released"),
    B("cb-31", "cr-aisling", "sd-kil-clubhouse", "pr-kil-clubhouse", "Shooter/editor", "confirmed"),
  ]);

  const confirmations = R<"callSheetConfirmations">({ openedAt: null, confirmedAt: null }, [
    { id: "cc-1", callSheetId: "cs-leinster", crewId: "cr-maeve", name: "Maeve Lally", openedAt: at(-1, 17), confirmedAt: at(-1, 17, 20) },
    { id: "cc-2", callSheetId: "cs-leinster", crewId: "cr-ewan", name: "Ewan Fairley", openedAt: at(-1, 18), confirmedAt: at(-1, 19) },
    { id: "cc-3", callSheetId: "cs-leinster", crewId: "cr-fionn", name: "Fionn Barry", openedAt: at(-1, 21) },
    { id: "cc-4", callSheetId: "cs-leinster", crewId: "cr-eimear", name: "Eimear Flood", openedAt: at(-1, 16, 30), confirmedAt: at(-1, 16, 45) },
    { id: "cc-5", callSheetId: "cs-leinster", crewId: "cr-grainne", name: "Gráinne Keogh" },
    { id: "cc-6", callSheetId: "cs-leinster", crewId: null, name: "Jenny Talbot (client)", openedAt: at(-1, 20) },
  ]);

  const crewAvailability = R<"crewAvailability">({ note: null }, [
    { id: "av-1", crewId: "cr-tom", date: day(8), status: "unavailable", note: "Away" },
    { id: "av-2", crewId: "cr-tom", date: day(9), status: "unavailable", note: "Away" },
    { id: "av-3", crewId: "cr-tom", date: day(16), status: "available", note: null },
    { id: "av-4", crewId: "cr-cathal", date: day(19), status: "available", note: null },
    { id: "av-5", crewId: "cr-james", date: day(19), status: "unavailable", note: "Booked elsewhere" },
    { id: "av-6", crewId: "cr-padraig", date: day(2), status: "unavailable", note: null },
  ]);

  const equipment = R<"equipment">({ owned: true, serial: null, status: "available" }, [
    { id: "eq-fx6-a", name: "Sony FX6 (A cam)", category: "camera", serial: "FX6-20031" },
    { id: "eq-fx6-b", name: "Sony FX6 (B cam)", category: "camera", serial: "FX6-20077" },
    { id: "eq-fx3", name: "Sony FX3", category: "camera", serial: "FX3-11902" },
    { id: "eq-primes", name: "Sigma cine primes (5-lens set)", category: "lens" },
    { id: "eq-zoom", name: "Sony 28–135 cine zoom", category: "lens" },
    { id: "eq-mavic", name: "DJI Mavic 3 Cine", category: "drone", serial: "DJI-M3C-5541" },
    { id: "eq-inspire", name: "DJI Inspire 3", category: "drone", owned: false, status: "booked" },
    { id: "eq-sound", name: "Sound Devices MixPre-6 kit", category: "sound" },
    { id: "eq-lavs", name: "Sennheiser wireless lavs (x4)", category: "sound" },
    { id: "eq-gimbal", name: "DJI RS 3 Pro gimbal", category: "grip" },
    { id: "eq-slider", name: "Edelkrone slider", category: "grip", status: "maintenance" },
    { id: "eq-lights", name: "Aputure 300d kit", category: "lighting" },
  ]);
  const kitBookings = R<"kitBookings">({ broughtBy: null }, [
    { id: "kb-1", equipmentId: "eq-fx6-a", shootDayId: "sd-kil-1", projectId: "pr-kil-summer", broughtBy: "Tom Ashworth" },
    { id: "kb-2", equipmentId: "eq-primes", shootDayId: "sd-kil-1", projectId: "pr-kil-summer", broughtBy: "Maeve Lally" },
    { id: "kb-3", equipmentId: "eq-inspire", shootDayId: "sd-kil-1", projectId: "pr-kil-summer", broughtBy: "Gráinne Keogh" },
    { id: "kb-4", equipmentId: "eq-gimbal", shootDayId: "sd-kil-1", projectId: "pr-kil-summer", broughtBy: "Cian Doyle" },
    { id: "kb-5", equipmentId: "eq-sound", shootDayId: "sd-kil-1", projectId: "pr-kil-summer", broughtBy: "Ewan Fairley" },
    { id: "kb-6", equipmentId: "eq-fx6-b", shootDayId: "sd-leinster", projectId: "pr-leinster", broughtBy: "Fionn Barry" },
    { id: "kb-7", equipmentId: "eq-fx6-a", shootDayId: "sd-leinster", projectId: "pr-leinster", broughtBy: "Maeve Lally" },
    { id: "kb-8", equipmentId: "eq-lavs", shootDayId: "sd-leinster", projectId: "pr-leinster", broughtBy: "Ewan Fairley" },
  ]);

  const offloadLogs = R<"offloadLogs">({ cleared: false }, [
    { id: "ol-1", shootDayId: "sd-harbour", card: "A001", camera: "FX6 A", drives: ["RAID-01", "Shuttle-07"], verifiedCopies: 2, checksumVerified: true, byName: "Tom Ashworth", at: at(-12, 18, 10), cleared: true },
    { id: "ol-2", shootDayId: "sd-harbour", card: "A002", camera: "FX6 A", drives: ["RAID-01", "Shuttle-07"], verifiedCopies: 2, checksumVerified: true, byName: "Tom Ashworth", at: at(-12, 18, 40), cleared: true },
    { id: "ol-3", shootDayId: "sd-harbour", card: "D001", camera: "Drone", drives: ["RAID-01"], verifiedCopies: 1, checksumVerified: false, byName: "Róisín Kiely", at: at(-12, 19, 5) },
    { id: "ol-4", shootDayId: "sd-rathcoole", card: "A001", camera: "Alexa Mini LF", drives: ["RAID-02", "Shuttle-03"], verifiedCopies: 2, checksumVerified: true, byName: "Ronan Fitzgerald", at: at(-30, 19), cleared: true },
    { id: "ol-5", shootDayId: "sd-kil-clubhouse", card: "A001", camera: "FX3", drives: ["RAID-01", "Shuttle-02"], verifiedCopies: 2, checksumVerified: true, byName: "Aisling Duffy", at: at(-20, 17) },
  ]);
  const incidents = R<"incidents">({ peopleInvolved: null, followUp: null, closed: false }, [
    { id: "inc-1", shootDayId: "sd-rathcoole", kind: "near_miss", description: "Stray ball from the 9th landed within ten yards of the camera position.", peopleInvolved: "Ronan Fitzgerald, Maeve Lally", followUp: "Spotter added for any position near a landing zone; added to the club rules section.", closed: true, reportedBy: "Sinéad Walsh" },
    { id: "inc-2", shootDayId: "sd-harbour", kind: "damage", description: "Lens hood cracked when a tripod tipped on the terrace in a gust.", followUp: "Claim on kit insurance; replacement ordered.", closed: false, reportedBy: "Tom Ashworth" },
  ]);

  /* ---------------------------------------------------------------- */
  /* Post                                                              */
  /* ---------------------------------------------------------------- */
  const deliverables = R<"deliverables">(
    { aspect: "9:16", durationSec: 30, captions: true, version: 1, editStage: "assembly", editorId: DARRAGH, reviewRound: null, reviewSentOn: null, internalApprovedBy: null, qcPassed: false, aiAssisted: false, fileUrl: null },
    [
      { id: "dl-1", projectId: "pr-kil-clubhouse", title: "Reopening reel · 9:16", platform: "Instagram", due: day(4), status: "client_review", editStage: "fine_cut", version: 2, reviewRound: 2, reviewSentOn: day(-2), internalApprovedBy: AIDAN },
      { id: "dl-2", projectId: "pr-kil-clubhouse", title: "Members' welcome · 16:9", platform: "YouTube", aspect: "16:9", durationSec: 90, due: day(6), status: "client_review", editStage: "fine_cut", reviewRound: 1, reviewSentOn: day(-1), internalApprovedBy: AIDAN },
      { id: "dl-3", projectId: "pr-kil-clubhouse", title: "Bar and terrace teaser · 1:1", platform: "Facebook", aspect: "1:1", durationSec: 20, due: day(6), status: "in_edit", editStage: "rough_cut" },
      { id: "dl-4", projectId: "pr-rathcoole", title: "Resort hero film · 16:9", platform: "Website", aspect: "16:9", durationSec: 150, due: day(3), status: "internal_review", editStage: "grade_sound", editorId: ORLA, version: 3 },
      { id: "dl-5", projectId: "pr-rathcoole", title: "Hero cut-downs · 9:16", platform: "Instagram", due: day(5), status: "in_edit", editStage: "fine_cut" },
      { id: "dl-6", projectId: "pr-harbour", title: "Christmas menu reel", platform: "Instagram", due: day(5), status: "client_review", editStage: "fine_cut", reviewRound: 1, reviewSentOn: day(-3), internalApprovedBy: AIDAN, aiAssisted: true },
      { id: "dl-6b", projectId: "pr-harbour", title: "Festive cocktails reel", platform: "TikTok", due: day(5), status: "in_edit", editStage: "rough_cut" },
      { id: "dl-7", projectId: "pr-glenmara", title: "Spa season film · 16:9", platform: "Website", aspect: "16:9", durationSec: 90, due: day(-8), status: "delivered", editStage: "delivered", version: 3, internalApprovedBy: AIDAN, qcPassed: true, fileUrl: "https://drive.google.com/file/d/glenmara-spa-final" },
      { id: "dl-7b", projectId: "pr-glenmara", title: "Spa rituals reels (x6)", platform: "Instagram", due: day(-8), status: "delivered", editStage: "delivered", version: 2, internalApprovedBy: AIDAN, qcPassed: true, fileUrl: "https://drive.google.com/drive/folders/glenmara-reels" },
      { id: "dl-8", projectId: "pr-kil-autumn", title: "Autumn open highlights", platform: "YouTube", aspect: "16:9", durationSec: 120, due: day(-55), status: "delivered", editStage: "delivered", qcPassed: true, internalApprovedBy: SINEAD, fileUrl: "https://drive.google.com/file/d/kil-autumn-final" },
      { id: "dl-9", projectId: "pr-kil-summer", title: "Summer membership film · 16:9", platform: "YouTube", aspect: "16:9", durationSec: 75, due: day(18), status: "in_edit", editStage: "ingest" },
      { id: "dl-10", projectId: "pr-kil-summer", title: "Summer social cut-downs · 9:16 (x8)", platform: "Instagram", due: day(20), status: "in_edit", editStage: "ingest" },
      { id: "dl-11", projectId: "pr-kil-summer", title: "Summer square cut-downs · 1:1 (x4)", platform: "Facebook", aspect: "1:1", due: day(20), status: "in_edit", editStage: "ingest" },
      { id: "dl-12", projectId: "pr-leinster", title: "Race day highlights · 16:9", platform: "YouTube", aspect: "16:9", durationSec: 120, due: day(6), status: "in_edit", editStage: "ingest" },
      { id: "dl-13", projectId: "pr-leinster", title: "Same-day social highlights (x10)", platform: "Instagram", due: day(5), status: "in_edit", editStage: "ingest" },
    ],
  );

  const reviewRounds = R<"reviewRounds">({ internalSignedOffBy: AIDAN, decidedBy: null, decidedOn: null, tasksCreated: false }, [
    { id: "rr-1", deliverableId: "dl-1", projectId: "pr-kil-clubhouse", round: 1, frameioUrl: "https://app.frame.io/reviews/kil-reopen-r1", frameioId: "fio-8812", status: "changes_requested", sentOn: day(-9), decidedBy: "Aoife Brennan", decidedOn: day(-7), tasksCreated: true },
    { id: "rr-2", deliverableId: "dl-1", projectId: "pr-kil-clubhouse", round: 2, frameioUrl: "https://app.frame.io/reviews/kil-reopen-r2", frameioId: "fio-8845", status: "awaiting_client", sentOn: day(-2) },
    { id: "rr-3", deliverableId: "dl-2", projectId: "pr-kil-clubhouse", round: 1, frameioUrl: "https://app.frame.io/reviews/kil-welcome-r1", frameioId: "fio-8851", status: "awaiting_client", sentOn: day(-1) },
    { id: "rr-4", deliverableId: "dl-6", projectId: "pr-harbour", round: 1, frameioUrl: "https://app.frame.io/reviews/harbour-menu-r1", frameioId: "fio-8860", status: "changes_requested", sentOn: day(-3), decidedBy: "Matt Kiernan", decidedOn: day(-1) },
    { id: "rr-5", deliverableId: "dl-4", projectId: "pr-rathcoole", round: 3, frameioUrl: "https://app.frame.io/reviews/rathcoole-hero-v3", frameioId: "fio-8870", status: "internal_review", sentOn: null, internalSignedOffBy: null },
    { id: "rr-6", deliverableId: "dl-7", projectId: "pr-glenmara", round: 2, frameioUrl: "https://app.frame.io/reviews/glenmara-spa-r2", frameioId: "fio-8701", status: "approved", sentOn: day(-14), decidedBy: "Sorcha Lane", decidedOn: day(-11), tasksCreated: true },
  ]);

  const reviewComments = R<"reviewComments">({ resolved: false, taskId: null }, [
    { id: "rc-c1", roundId: "rr-2", projectId: "pr-kil-clubhouse", author: "Aoife Brennan", timecode: "00:03", body: "Love the opening drone shot. Can the logo come in a beat later?" },
    { id: "rc-c2", roundId: "rr-2", projectId: "pr-kil-clubhouse", author: "Aoife Brennan", timecode: "00:11", body: "The bar shot feels dark, can we brighten it?" },
    { id: "rc-c3", roundId: "rr-2", projectId: "pr-kil-clubhouse", author: "Declan Hughes", timecode: "00:16", body: "That's the old flag on the 18th; we changed it in May. Can we use a different angle?" },
    { id: "rc-c4", roundId: "rr-2", projectId: "pr-kil-clubhouse", author: "Aoife Brennan", timecode: "00:24", body: "End card: please use 'Book your tee time' not 'Book now'." },
    { id: "rc-c5", roundId: "rr-4", projectId: "pr-harbour", author: "Matt Kiernan", timecode: "00:05", body: "Can we lose the shot of the empty dining room?" },
    { id: "rc-c6", roundId: "rr-4", projectId: "pr-harbour", author: "Matt Kiernan", timecode: "00:14", body: "Music is a bit too upbeat for us, something warmer?" },
    { id: "rc-c7", roundId: "rr-4", projectId: "pr-harbour", author: "Matt Kiernan", timecode: "00:21", body: "Price on the menu card is last year's, please blur or cut." },
    { id: "rc-c8", roundId: "rr-1", projectId: "pr-kil-clubhouse", author: "Aoife Brennan", timecode: "00:08", body: "Too long on the car park.", resolved: true, taskId: "t-9" },
  ]);

  /* ---------------------------------------------------------------- */
  /* Finance                                                           */
  /* ---------------------------------------------------------------- */
  const invoices = R<"invoices">({ kind: "milestone", vatRatePct: 23, accountingId: null, lastReminderOn: null }, [
    { id: "in-1", number: "MAV-1041", clientId: "cl-kilbrannagh", projectId: "pr-kil-autumn", kind: "final", amount: eur(5400), issued: day(-60), due: day(-30), status: "paid", paidOn: day(-33), accountingId: "XRO-I-1041" },
    { id: "in-2", number: "MAV-1052", clientId: "cl-kilbrannagh", projectId: "pr-kil-clubhouse", kind: "deposit", amount: eur(3100), issued: day(-40), due: day(-10), status: "issued", paidOn: null, accountingId: "XRO-I-1052", lastReminderOn: day(-3) },
    { id: "in-3", number: "MAV-1058", clientId: "cl-kilbrannagh", projectId: "pr-kil-summer", kind: "deposit", amount: eur(9250), issued: day(-24), due: day(6), status: "issued", paidOn: null, accountingId: "XRO-I-1058" },
    { id: "in-4", number: "MAV-1059", clientId: "cl-kilbrannagh", projectId: "pr-kil-summer", kind: "final", amount: eur(9250), issued: day(0), due: day(30), status: "draft", paidOn: null },
    { id: "in-5", number: "MAV-1044", clientId: "cl-glenmara", projectId: "pr-glenmara", kind: "deposit", amount: eur(8400), issued: day(-70), due: day(-40), status: "paid", paidOn: day(-41), accountingId: "XRO-I-1044" },
    { id: "in-6", number: "MAV-1063", clientId: "cl-glenmara", projectId: "pr-glenmara", kind: "final", amount: eur(8400), issued: day(-5), due: day(25), status: "issued", paidOn: null, accountingId: "XRO-I-1063" },
    { id: "in-7", number: "MAV-1047", clientId: "cl-rathcoole", projectId: "pr-rathcoole", kind: "milestone", amount: eur(14250), issued: day(-48), due: day(-18), status: "paid", paidOn: day(-20), accountingId: "XRO-I-1047" },
    { id: "in-8", number: "MAV-1049", clientId: "cl-harbour", projectId: "pr-harbour", kind: "deposit", amount: eur(4450), issued: day(-45), due: day(-15), status: "issued", paidOn: null, accountingId: "XRO-I-1049" },
    { id: "in-9", number: "MAV-1055", clientId: "cl-leinster-classic", projectId: "pr-leinster", kind: "deposit", amount: eur(11250), issued: day(-14), due: day(16), status: "issued", paidOn: null, accountingId: "XRO-I-1055" },
    { id: "in-10", number: "MAV-1050", clientId: "cl-ballyfane", projectId: "pr-ballyfane", kind: "deposit", amount: eur(9600), issued: day(-10), due: day(20), status: "paid", paidOn: day(-3), accountingId: "XRO-I-1050" },
    { id: "in-11", number: "MAV-1021", clientId: "cl-glenmara", projectId: "pr-glenmara-spring", kind: "final", amount: eur(12400), issued: day(-150), due: day(-120), status: "paid", paidOn: day(-118), accountingId: "XRO-I-1021" },
    { id: "in-12", number: "MAV-1033", clientId: "cl-dunlewey", projectId: "pr-dunlewey", kind: "deposit", amount: eur(7100), issued: day(-6), due: day(24), status: "issued", paidOn: null, accountingId: "XRO-I-1033" },
    { id: "in-13", number: "MAV-1036", clientId: "cl-rathcoole", projectId: "pr-rathcoole", kind: "deposit", amount: eur(14250), issued: day(-100), due: day(-70), status: "paid", paidOn: day(-75), accountingId: "XRO-I-1036" },
  ]);

  const billingMilestones = R<"billingMilestones">({ invoiceId: null }, [
    { id: "bm-1", projectId: "pr-kil-summer", kind: "deposit", label: "50% on booking", pct: 50, amount: eur(9250), due: day(-24), status: "raised", invoiceId: "in-3" },
    { id: "bm-2", projectId: "pr-kil-summer", kind: "final", label: "50% on delivery", pct: 50, amount: eur(9250), due: day(21), status: "planned", invoiceId: "in-4" },
    { id: "bm-3", projectId: "pr-ballyfane", kind: "deposit", label: "30% on booking", pct: 30, amount: eur(9600), due: day(-10), status: "raised", invoiceId: "in-10" },
    { id: "bm-4", projectId: "pr-ballyfane", kind: "milestone", label: "40% after the shoot", pct: 40, amount: eur(12800), due: day(24), status: "planned" },
    { id: "bm-5", projectId: "pr-ballyfane", kind: "final", label: "30% on delivery", pct: 30, amount: eur(9600), due: day(38), status: "planned" },
    { id: "bm-6", projectId: "pr-leinster", kind: "deposit", label: "50% on booking", pct: 50, amount: eur(11250), due: day(-14), status: "raised", invoiceId: "in-9" },
    { id: "bm-7", projectId: "pr-leinster", kind: "final", label: "50% after race day", pct: 50, amount: eur(11250), due: day(7), status: "planned" },
    { id: "bm-8", projectId: "pr-harbour", kind: "final", label: "50% on delivery", pct: 50, amount: eur(4450), due: day(5), status: "planned" },
    { id: "bm-9", projectId: "pr-dunlewey", kind: "final", label: "50% on delivery", pct: 50, amount: eur(7100), due: day(30), status: "planned" },
  ]);

  const freelancerInvoices = R<"freelancerInvoices">({ bookingId: null, description: null, approvedBy: null }, [
    { id: "fi-1", crewId: "cr-tom", projectId: "pr-rathcoole", bookingId: "cb-5", reference: "TA-031", description: "Camera operator, 2 days", amount: eur(1300), submitted: day(-28), status: "paid", approvedBy: SINEAD, paidOn: day(-12) },
    { id: "fi-2", crewId: "cr-tom", projectId: "pr-kil-autumn", bookingId: "cb-13", reference: "TA-027", amount: eur(650), submitted: day(-58), status: "paid", approvedBy: SINEAD, paidOn: day(-40) },
    { id: "fi-3", crewId: "cr-tom", projectId: "pr-glenmara", bookingId: "cb-12", reference: "TA-034", description: "B camera, 1.5 days", amount: eur(975), submitted: day(-9), status: "approved", approvedBy: SINEAD, paidOn: null },
    { id: "fi-4", crewId: "cr-tom", projectId: "pr-harbour", bookingId: "cb-11", reference: "TA-035", description: "Camera operator, 1 day", amount: eur(650), submitted: day(-4), status: "submitted", paidOn: null },
    { id: "fi-5", crewId: "cr-grainne", projectId: "pr-rathcoole", bookingId: "cb-27", reference: "GK-112", amount: eur(1500), submitted: day(-27), status: "paid", approvedBy: SINEAD, paidOn: day(-11) },
    { id: "fi-6", crewId: "cr-ewan", projectId: "pr-leinster", reference: "EF-0098", description: "Sound, recce and prep", amount: gbp(560), submitted: day(-3), status: "submitted", paidOn: null },
    { id: "fi-7", crewId: "cr-ronan", projectId: "pr-rathcoole", bookingId: "cb-28", reference: "RF-2207", amount: eur(2850), submitted: day(-25), status: "queried", paidOn: null, description: "DP, 3 days (overtime query)" },
  ]);

  const purchaseOrders = R<"purchaseOrders">({}, [
    { id: "po-1", number: "PO-0311", supplier: "CineHire Dublin", projectId: "pr-kil-summer", category: "kit", amount: eur(1450), status: "approved" },
    { id: "po-2", number: "PO-0312", supplier: "SkyLens Aerial", projectId: "pr-kil-summer", category: "kit", amount: eur(600), status: "draft" },
    { id: "po-3", number: "PO-0305", supplier: "Soundbed Music Library", projectId: "pr-harbour", category: "licence", amount: eur(240), status: "invoiced" },
    { id: "po-4", number: "PO-0298", supplier: "The Grading Room", projectId: "pr-rathcoole", category: "post", amount: eur(2200), status: "paid" },
  ]);

  const expenses = R<"expenses">({ receiptUrl: null, projectId: null }, [
    { id: "ex-1", userId: CIAN, projectId: "pr-kil-summer", category: "travel", description: "Mileage: recce to Kilbrannagh (62 miles)", amount: eur(26.04), date: day(-8), status: "approved", receiptUrl: "https://drive.google.com/file/d/receipt-ex1" },
    { id: "ex-2", userId: CIAN, projectId: "pr-leinster", category: "parking", description: "Bray seafront parking", amount: eur(12), date: day(-3), status: "submitted", receiptUrl: "https://drive.google.com/file/d/receipt-ex2" },
    { id: "ex-3", userId: SINEAD, projectId: "pr-ballyfane", category: "meals", description: "Lunch with club GM at Ballyfane", amount: eur(64.5), date: day(-6), status: "submitted" },
    { id: "ex-4", userId: DARRAGH, projectId: null, category: "kit", description: "SSD for edit suite", amount: eur(189), date: day(-15), status: "paid" },
  ]);

  const usageBuyouts = R<"usageBuyouts">({ deliverableId: null }, [
    { id: "ub-1", clientId: "cl-glenmara", deliverableId: "dl-7", asset: "Spa season film", media: "paid", territory: "Ireland and UK", start: day(-8), expires: day(357), renewalFee: eur(1500), status: "active" },
    { id: "ub-2", clientId: "cl-kilbrannagh", deliverableId: "dl-8", asset: "Autumn open highlights", media: "paid", territory: "Ireland", start: day(-340), expires: day(25), renewalFee: eur(800), status: "expiring" },
    { id: "ub-3", clientId: "cl-glenmara", asset: "Spring weddings film", media: "both", territory: "Worldwide", start: day(-120), expires: day(245), renewalFee: eur(1200), status: "active" },
  ]);

  const contracts = R<"contracts">({ clientId: null, crewId: null, fileUrl: null }, [
    { id: "ct-1", party: "Kilbrannagh Golf & Country Club", partyKind: "client", kind: "msa", clientId: "cl-kilbrannagh", signed: day(-400), renewal: day(-35), fileUrl: "https://drive.google.com/file/d/msa-kilbrannagh" },
    { id: "ct-2", party: "Ballyfane Links", partyKind: "client", kind: "sow", clientId: "cl-ballyfane", signed: day(-12), renewal: null, fileUrl: "https://drive.google.com/file/d/sow-ballyfane" },
    { id: "ct-3", party: "Tom Ashworth", partyKind: "crew", kind: "freelancer", crewId: "cr-tom", signed: day(-300), renewal: day(65) },
    { id: "ct-4", party: "Gráinne Keogh", partyKind: "crew", kind: "freelancer", crewId: "cr-grainne", signed: day(-280), renewal: day(85) },
    { id: "ct-5", party: "Rathcoole Castle Golf Resort", partyKind: "client", kind: "msa", clientId: "cl-rathcoole", signed: day(-200), renewal: day(165) },
    { id: "ct-6", party: "CineHire Dublin", partyKind: "supplier", kind: "msa", signed: day(-500), renewal: day(20) },
  ]);

  const clientFeedback = R<"clientFeedback">({}, [
    { id: "fb-1", clientId: "cl-kilbrannagh", projectId: "pr-kil-autumn", date: day(-50), score: 5, comment: "Highlights went down a storm with members." },
    { id: "fb-2", clientId: "cl-kilbrannagh", projectId: "pr-kil-clubhouse", date: day(-8), score: 4, comment: "Love the first cut, a few timing tweaks." },
    { id: "fb-3", clientId: "cl-glenmara", projectId: "pr-glenmara", date: day(-4), score: 5, comment: "Exactly the calm, premium feel we wanted." },
    { id: "fb-4", clientId: "cl-rathcoole", projectId: "pr-rathcoole", date: day(-9), score: 3, comment: "Worried about the delivery date slipping." },
    { id: "fb-5", clientId: "cl-harbour", projectId: "pr-harbour", date: day(-6), score: 4, comment: "Great shoot day, team were brilliant." },
    { id: "fb-6", clientId: "cl-glenmara", projectId: "pr-glenmara-spring", date: day(-118), score: 4, comment: "Lovely film, the edit took a round longer than planned." },
    { id: "fb-7", clientId: "cl-leinster-classic", projectId: "pr-leinster", date: day(-7), score: 5, comment: "Really organised pre-production." },
  ]);

  /* ---------------------------------------------------------------- */
  /* Sales                                                             */
  /* ---------------------------------------------------------------- */
  const leads = R<"leads">({ clientId: null, expectedStart: null, ownerId: AIDAN, template: "golf", tier: null, brief: null, projectId: null, source: "Referral" }, [
    { id: "ld-1", name: "Ashgrove Park · Pro-am", company: "Ashgrove Park Golf Club", clientId: "cl-ashgrove", stage: "qualified", value: eur(12000), probability: 40, source: "Inbound email", expectedStart: day(20), tier: "eagle", projectId: "pr-ashgrove", brief: "Pro-am weekend in June: highlights and sponsor content." },
    { id: "ld-2", name: "Carrigmore · Social series", company: "Carrigmore Golf Club", clientId: "cl-carrigmore", stage: "estimate_sent", value: eur(7800), probability: 60, expectedStart: day(4), tier: "birdie", projectId: "pr-carrigmore", brief: "Six reels to attract new members aged 25 to 40." },
    { id: "ld-3", name: "Strandhill Links Lodge · Summer stays", company: "Strandhill Links Lodge", clientId: "cl-strand", stage: "new", value: eur(9500), probability: 15, template: "hospitality", source: "Website form", expectedStart: day(60) },
    { id: "ld-4", name: "Kilbrannagh · Junior academy", company: "Kilbrannagh Golf & Country Club", clientId: "cl-kilbrannagh", stage: "negotiating", value: eur(6400), probability: 75, tier: "birdie", ownerId: RUAIRI, expectedStart: day(35) },
    { id: "ld-5", name: "Ballyfane Links · Member stories", company: "Ballyfane Links", clientId: "cl-ballyfane", stage: "estimate_sent", value: eur(15000), probability: 50, tier: "eagle", expectedStart: day(70) },
    { id: "ld-6", name: "Corrib Shore Hotel · Rebrand", company: "Corrib Shore Hotel", stage: "brief_received", value: eur(21000), probability: 25, template: "hospitality", source: "Agency referral", tier: "albatross", brief: "New brand launch in spring: hero film and stills.", expectedStart: day(90) },
    { id: "ld-7", name: "Rathcoole Castle · Golf weekends", company: "Rathcoole Castle Golf Resort", clientId: "cl-rathcoole", stage: "lost", value: eur(8000), probability: 0 },
    { id: "ld-8", name: "Dunlewey Bay · Winter breaks", company: "Dunlewey Bay Golf Club", clientId: "cl-dunlewey", stage: "won", value: eur(14200), probability: 100, tier: "eagle", projectId: "pr-dunlewey" },
    { id: "ld-9", name: "Ardmore Head · Season launch", company: "Ardmore Head Golf Club", clientId: "cl-ardglass", stage: "new", value: eur(14500), probability: 20, tier: "eagle", source: "Growth agent", expectedStart: day(110) },
  ]);

  const summary = (description: string, quantity: number, unit: string, total: number): T.EstimateSummaryLine => ({ description, quantity, unit, total: eur(total) });
  const estimates = R<"estimates">({ leadId: null, projectId: null, version: 1, currency: "EUR", markupPct: 15, vatRatePct: 23, shootDates: [], validUntil: null, sentOn: null, approvedOn: null, capacity: null }, [
    { id: "es-1", number: "EST-2041", leadId: "ld-2", projectId: "pr-carrigmore", clientId: "cl-carrigmore", title: "Carrigmore · New members' social series (Birdie)", version: 2, status: "sent", shootDates: [day(9)], subtotal: eur(6783), total: eur(7800), sentOn: day(-3), validUntil: day(27), capacity: "green", summaryLines: [summary("Shooter/editor", 1, "day", 863), summary("Producer", 1.5, "day", 949), summary("Edit (6 reels)", 4, "day", 2760), summary("Captions", 6, "deliverable", 311), summary("Library music", 2, "track", 575), summary("Mileage", 260, "mile", 179)] },
    { id: "es-2", number: "EST-2044", leadId: "ld-5", clientId: "cl-ballyfane", title: "Ballyfane Links · Member stories (Eagle)", status: "sent", shootDates: [day(65), day(66)], subtotal: eur(13043), total: eur(15000), sentOn: day(-6), validUntil: day(24), capacity: "amber", summaryLines: [summary("Director of photography", 2, "day", 2875), summary("Drone pilot", 1, "day", 1150), summary("Producer", 3, "day", 1898), summary("Edit and grade", 6, "day", 4600)] },
    { id: "es-3", number: "EST-2046", leadId: "ld-4", clientId: "cl-kilbrannagh", title: "Kilbrannagh · Junior academy (Birdie)", status: "draft", shootDates: [day(36)], subtotal: eur(5565), total: eur(6400), capacity: "green", summaryLines: [] },
    { id: "es-4", number: "EST-2032", leadId: "ld-8", projectId: "pr-dunlewey", clientId: "cl-dunlewey", title: "Dunlewey Bay · Winter golf breaks (Eagle)", status: "approved", shootDates: [day(12), day(13)], subtotal: eur(12348), total: eur(14200), sentOn: day(-20), approvedOn: day(-14), capacity: "green", summaryLines: [summary("Shoot crew, 2 days", 1, "package", 7200), summary("Edit, grade and captions", 1, "package", 5400), summary("Drone and stills", 1, "package", 1600)] },
    { id: "es-5", number: "EST-2047", clientId: "cl-kilbrannagh", title: "Kilbrannagh · Summer film extra cut-downs", status: "sent", shootDates: [], subtotal: eur(1565), total: eur(1800), sentOn: day(-1), validUntil: day(29), summaryLines: [summary("Extra 9:16 cut-downs", 4, "deliverable", 1380), summary("Captions", 4, "deliverable", 207), summary("Library music", 1, "track", 213)] },
  ]);
  const L = (id: string, estimateId: string, rateCardId: string | null, category: T.RateCategory, description: string, quantity: number, unit: string, cost: number, sell: number) =>
    ({ id, estimateId, rateCardId, category, description, quantity, unit, unitCost: eur(cost), unitSell: eur(sell), actualQuantity: null });
  const estimateLines = R<"estimateLines">({ actualQuantity: null }, [
    L("el-1", "es-1", "rc-shooter", "crew", "Shooter/editor", 1, "day", 520, 750),
    L("el-2", "es-1", "rc-producer", "crew", "Producer", 1.5, "day", 340, 550),
    L("el-3", "es-1", "rc-edit", "post", "Edit (6 reels)", 4, "day", 330, 600),
    L("el-4", "es-1", "rc-captions", "post", "Captions", 6, "deliverable", 15, 45),
    L("el-5", "es-1", "rc-music-lib", "licence", "Library music", 2, "track", 120, 250),
    L("el-6", "es-1", "rc-mileage", "travel", "Mileage", 260, "mile", 0.42, 0.6),
    L("el-7", "es-2", "rc-dp", "crew", "Director of photography", 2, "day", 900, 1250),
    L("el-8", "es-2", "rc-drone", "crew", "Drone pilot", 1, "day", 700, 1000),
    L("el-9", "es-2", "rc-producer", "crew", "Producer", 3, "day", 340, 550),
    L("el-10", "es-2", "rc-edit", "post", "Edit and grade", 6, "day", 360, 667),
    L("el-11", "es-3", "rc-shooter", "crew", "Shooter/editor", 1, "day", 520, 750),
    L("el-12", "es-3", "rc-edit", "post", "Edit (6 reels)", 4, "day", 330, 600),
    L("el-13", "es-3", "rc-producer", "crew", "Producer", 2, "day", 340, 550),
    L("el-14", "es-3", "rc-music-lib", "licence", "Library music", 2, "track", 120, 250),
    L("el-15", "es-5", "rc-edit", "post", "Extra 9:16 cut-downs", 4, "deliverable", 180, 300),
  ]);

  const caseStudies = R<"caseStudies">({ publishedUrl: null }, [
    { id: "cs-glenmara-spring", projectId: "pr-glenmara-spring", title: "Glenmara: a spring weddings film that filled the diary", summary: "A calm, cinematic wedding film and six reels for Glenmara's spring season.", results: "Wedding enquiries up 38% in the eight weeks after launch.", status: "published", publishedUrl: "https://mavericksocial.com/work/glenmara-weddings" },
    { id: "cs-kil-autumn", projectId: "pr-kil-autumn", title: "Kilbrannagh: autumn open highlights", summary: "Same-week highlights of the club's autumn open.", results: "Most-watched video on the club's channel this year.", status: "with_client" },
    { id: "cs-glenmara", projectId: "pr-glenmara", title: "Glenmara: spa season campaign", summary: "", results: "", status: "draft" },
  ]);
  const pitches = R<"pitches">({ deckUrl: null, leadId: null }, [
    { id: "pi-1", prospect: "Golf Ireland regional series", kind: "tender", due: day(12), status: "drafting", deckUrl: "https://docs.google.com/presentation/d/pitch-golf-ireland" },
    { id: "pi-2", prospect: "Corrib Shore Hotel", kind: "credentials", due: day(5), status: "drafting", leadId: "ld-6" },
    { id: "pi-3", prospect: "Atlantic Coast Golf Trail", kind: "credentials", due: day(-20), status: "won" },
  ]);

  /* ---------------------------------------------------------------- */
  /* Briefs, decks and shots                                           */
  /* ---------------------------------------------------------------- */
  const briefs = R<"briefs">({ budgetRange: null, submittedBy: null, status: "converted", references: [], projectId: null, clientId: null }, [
    { id: "br-kil-summer", projectId: "pr-kil-summer", clientId: "cl-kilbrannagh", title: "Summer membership film", objective: "Drive summer memberships and green-fee bookings for the new season.", keyMessages: "Best mountain course in Leinster; a warm welcome; new clubhouse and terrace.", audience: "Golfers aged 30 to 60 within 90 minutes of the club, plus lapsed members.", mustHaves: "Mountains in every hero shot; the 7th and 12th holes; the new terrace.", references: ["https://vimeo.com/channels/golf-references", "https://www.instagram.com/explore/tags/golfcourse/"], toneWords: ["confident", "warm", "unhurried"], platforms: ["Instagram", "YouTube", "Facebook"], submittedBy: AOIFE },
    { id: "br-dunlewey", projectId: "pr-dunlewey", clientId: "cl-dunlewey", title: "Winter golf breaks", objective: "Sell midweek winter golf breaks to UK and Northern Irish golfers.", keyMessages: "Play links golf all winter; the lodge, the fire, the bay.", audience: "Golf groups and couples, 40+.", mustHaves: "Fireside and bar; the 3rd hole by the bay.", toneWords: ["cosy", "wild", "honest"], platforms: ["Instagram", "Facebook"] },
    { id: "br-ballyfane", projectId: "pr-ballyfane", clientId: "cl-ballyfane", title: "Championship course tour", objective: "A flagship course tour that sells the championship links to international visitors.", keyMessages: "Atlantic links; championship pedigree; Kerry welcome.", audience: "Overseas golf travellers and tour operators.", mustHaves: "Full 18-hole flyover; GM and head pro interviews.", toneWords: ["epic", "elemental", "premium"], platforms: ["YouTube", "Website", "Instagram"] },
    { id: "br-portal-1", clientId: "cl-kilbrannagh", title: "Junior academy launch", objective: "Get more families signed up to the junior academy for spring.", keyMessages: "Fun, safe, PGA coaching, all abilities.", audience: "Parents of 8 to 14-year-olds locally.", mustHaves: "Kids having fun; the coaching bays.", toneWords: ["bright", "friendly"], platforms: ["Instagram", "Facebook"], budgetRange: "€5,000–€8,000", submittedBy: AOIFE, status: "in_review" },
  ]);

  const decks = R<"decks">({ shareLink: null, clientApprovedOn: null, lockedBy: null }, [
    { id: "dk-kil-summer", projectId: "pr-kil-summer", version: 3, status: "shared", shareLink: "/portal/client/deck?project=pr-kil-summer" },
    { id: "dk-dunlewey", projectId: "pr-dunlewey", version: 1, status: "in_progress" },
    { id: "dk-ballyfane", projectId: "pr-ballyfane", version: 2, status: "shared" },
  ]);

  const deckSections: T.DeckSection[] = [];
  const deckPlan: { deckId: string; projectId: string; brief: T.Brief; place: string; tierLabel: string; statusFor: (kind: string, index: number) => T.DeckSectionStatus }[] = [
    { deckId: "dk-kil-summer", projectId: "pr-kil-summer", brief: briefs[0], place: "Kilbrannagh", tierLabel: "Eagle", statusFor: (kind, i) => (["brief", "concepts", "mood", "audience"].includes(kind) ? "client_approved" : i % 3 === 0 ? "in_progress" : kind === "running_order" ? "ai_draft" : "in_progress") },
    { deckId: "dk-dunlewey", projectId: "pr-dunlewey", brief: briefs[1], place: "Dunlewey Bay", tierLabel: "Eagle", statusFor: (kind) => (["brief"].includes(kind) ? "in_progress" : "ai_draft") },
    { deckId: "dk-ballyfane", projectId: "pr-ballyfane", brief: briefs[2], place: "Ballyfane", tierLabel: "Albatross", statusFor: (kind) => (["brief", "concepts"].includes(kind) ? "client_approved" : "in_progress") },
  ];
  for (const plan of deckPlan) {
    const project = projects.find((candidate) => candidate.id === plan.projectId)!;
    const client = clients.find((candidate) => candidate.id === project.clientId)!;
    const drafted = draftDeckSections({
      projectName: project.name,
      clientName: client.name,
      template: project.template,
      tierLabel: plan.tierLabel,
      place: plan.place,
      objective: plan.brief.objective,
      keyMessages: plan.brief.keyMessages,
      audience: plan.brief.audience,
      mustHaves: plan.brief.mustHaves,
      toneWords: plan.brief.toneWords,
      platforms: plan.brief.platforms,
    });
    DECK_SECTIONS.forEach((spec, index) => {
      if (spec.golfOnly && project.template !== "golf") return;
      const status = spec.source === "live" ? "in_progress" : spec.source === "team" ? "in_progress" : plan.statusFor(spec.kind, index);
      deckSections.push({
        id: `ds-${plan.deckId}-${spec.kind}`,
        createdAt: stamp,
        updatedAt: stamp,
        createdBy: AIDAN,
        updatedBy: AIDAN,
        actorType: spec.source === "ai" ? "agent" : "person",
        deckId: plan.deckId,
        projectId: plan.projectId,
        stage: spec.stage,
        kind: spec.kind,
        title: spec.title,
        position: index,
        content:
          drafted[spec.kind] ??
          (spec.kind === "talent" ? "- Declan Hughes, head professional: first tee and a tip on the 7th\n- Two long-standing members: the welcome, the view from the terrace\n- Releases: to be signed on the day" : ""),
        source: spec.source,
        ownerId: spec.owner.includes("Creative") ? FIONA : spec.owner === "Leadership & Ops" ? AIDAN : project.producerId,
        status,
        clientVisible: spec.clientVisible,
        crewVisible: spec.crewVisible,
        internalOnly: Boolean(spec.internalOnly),
      });
    });
  }

  const shots = R<"shots">({ shootDayId: null, deliverableId: null, done: false }, [
    { id: "sh-1", projectId: "pr-kil-summer", shootDayId: "sd-kil-1", deliverableId: "dl-9", number: 1, description: "Sunrise drone reveal over the 7th green with the Sugarloaf behind", aspects: ["16:9", "9:16"], place: "7th hole", timeOfDay: "Sunrise" },
    { id: "sh-2", projectId: "pr-kil-summer", shootDayId: "sd-kil-1", deliverableId: "dl-9", number: 2, description: "Greenkeeper's first cut, low angle, mist", aspects: ["16:9", "9:16"], place: "1st green", timeOfDay: "Early morning" },
    { id: "sh-3", projectId: "pr-kil-summer", shootDayId: "sd-kil-1", deliverableId: "dl-10", number: 3, description: "Declan's tee shot on the 1st, slow motion, tracking ball flight", aspects: ["9:16", "1:1"], place: "1st tee", timeOfDay: "Morning" },
    { id: "sh-4", projectId: "pr-kil-summer", shootDayId: "sd-kil-1", deliverableId: "dl-10", number: 4, description: "Pro tip on the 7th: club choice into the green", aspects: ["9:16"], place: "7th hole", timeOfDay: "Morning" },
    { id: "sh-5", projectId: "pr-kil-summer", shootDayId: "sd-kil-1", deliverableId: "dl-9", number: 5, description: "Gimbal walk: members chatting down the 12th fairway", aspects: ["16:9"], place: "12th hole", timeOfDay: "Midday" },
    { id: "sh-6", projectId: "pr-kil-summer", shootDayId: "sd-kil-1", deliverableId: "dl-11", number: 6, description: "Terrace details: coffee, scorecards, the view", aspects: ["1:1", "9:16"], place: "Clubhouse terrace", timeOfDay: "Afternoon" },
    { id: "sh-7", projectId: "pr-kil-summer", shootDayId: "sd-kil-1", deliverableId: "dl-9", number: 7, description: "Golden hour drone: full course to the lake", aspects: ["16:9", "9:16"], place: "Course", timeOfDay: "Golden hour" },
    { id: "sh-8", projectId: "pr-kil-summer", shootDayId: "sd-kil-2", deliverableId: "dl-10", number: 8, description: "Junior academy: coaching bay, kids laughing", aspects: ["9:16"], place: "Academy", timeOfDay: "Morning" },
    { id: "sh-9", projectId: "pr-leinster", shootDayId: "sd-leinster", deliverableId: "dl-13", number: 1, description: "Start line wide from the bandstand", aspects: ["9:16", "16:9"], place: "Start line", timeOfDay: "Morning" },
    { id: "sh-10", projectId: "pr-leinster", shootDayId: "sd-leinster", deliverableId: "dl-12", number: 2, description: "Drone tracking the leaders along the seafront", aspects: ["16:9"], place: "Seafront", timeOfDay: "Morning" },
    { id: "sh-11", projectId: "pr-leinster", shootDayId: "sd-leinster", deliverableId: "dl-13", number: 3, description: "Finish line reactions, long lens", aspects: ["9:16"], place: "Finish", timeOfDay: "Midday" },
  ]);

  /* ---------------------------------------------------------------- */
  /* Crew searches                                                     */
  /* ---------------------------------------------------------------- */
  const crewSearches = R<"crewSearches">({ summary: null, agentRunId: null }, [
    { id: "srch-1", projectId: "pr-ballyfane", centreName: "Ballyfane Links", lat: 52.5106, lng: -9.6731, radiusMiles: 60, roles: ["Drone pilot", "Sound recordist", "Photographer"], dates: [day(19), day(21), day(23)], runBy: SINEAD, status: "complete", summary: "6 matches across 3 roles: 4 from the crew database, 2 from the web.", agentRunId: "ar-crew-1" },
  ]);
  const crewSearchResults = R<"crewSearchResults">({ crewId: null, email: null, phone: null, portfolioUrl: null, note: null, flags: [], action: "none", workedWithUs: false }, [
    { id: "csr-1", searchId: "srch-1", crewId: "cr-cathal", name: "Cathal Ó Súilleabháin", role: "Director of photography", baseTown: "Killarney", distanceMiles: 29.8, inDatabase: true, availability: "pencilled", email: "cathal.o.suilleabhain@crew.example", experience: "Golf, landscape", workedWithUs: true, sourceUrl: "Crew database", rank: 1, note: "Top pick: closest DP with golf credits; already pencilled.", action: "pencilled" },
    { id: "csr-2", searchId: "srch-1", crewId: "cr-roisin", name: "Róisín Kiely", role: "Drone pilot", baseTown: "Kinsale", distanceMiles: 70.6, inDatabase: true, availability: "free", email: "roisin.kiely@crew.example", experience: "Hospitality, coastal", workedWithUs: true, sourceUrl: "Crew database", rank: 1, note: "Strong coastal aerials; just outside the radius.", flags: ["Outside radius"] },
    { id: "csr-3", searchId: "srch-1", name: "Mairéad Kinsella", role: "Drone pilot", baseTown: "Arklow", distanceMiles: 168, inDatabase: false, availability: "unknown", email: "hello@kinsella-aerial.example", experience: "Coastal and golf aerials, IAA STS licence listed", sourceUrl: "https://www.example.com/aerial/kinsella", rank: 2, flags: ["Outside radius", "Unverified contact"] },
    { id: "csr-4", searchId: "srch-1", crewId: "cr-una", name: "Úna Brosnan", role: "Camera assistant", baseTown: "Tralee", distanceMiles: 14.3, inDatabase: true, availability: "free", experience: "Golf", workedWithUs: true, sourceUrl: "Crew database", rank: 1 },
    { id: "csr-5", searchId: "srch-1", crewId: "cr-sean", name: "Seán Mulcahy", role: "Photographer", baseTown: "Limerick", distanceMiles: 46.2, inDatabase: true, availability: "free", experience: "Sport", workedWithUs: false, sourceUrl: "Crew database", rank: 1, note: "Sport stills; ask for golf examples." },
    { id: "csr-6", searchId: "srch-1", name: "Barry Twomey", role: "Sound recordist", baseTown: "Greystones", distanceMiles: 172, inDatabase: false, availability: "unknown", experience: "Sports interviews; kit list on site", sourceUrl: "https://www.example.com/sound/twomey", rank: 1, flags: ["Outside radius"], note: "No sound recordist within 60 miles in the database." },
  ]);

  const suppliers = R<"suppliers">({ contactName: null, email: null, phone: null, notes: null }, [
    { id: "su-1", name: "CineHire Dublin", kind: "rental", contactName: "Lisa Hand", email: "bookings@cinehire.example", phone: "+353 1 555 0300", town: "Dublin", notes: "Camera and lens rental; 10% discount on 3+ days." },
    { id: "su-2", name: "SkyLens Aerial", kind: "rental", email: "hire@skylens.example", town: "Naas", notes: "Inspire 3 hire with pilot." },
    { id: "su-3", name: "The Grading Room", kind: "studio", email: "book@gradingroom.example", town: "Dublin" },
    { id: "su-4", name: "Fairway Catering", kind: "catering", email: "orders@fairwaycatering.example", town: "Wicklow" },
    { id: "su-5", name: "Westside Vans", kind: "transport", email: "vans@westside.example", town: "Galway" },
    { id: "su-6", name: "Soundbed Music Library", kind: "other", email: "licensing@soundbed.example", town: "London", notes: "Library licences; premium tracks on request." },
  ]);

  const footageClips = R<"footageClips">({ expires: null, aiTagged: true }, [
    { id: "fc-1", projectId: "pr-kil-autumn", title: "Sunrise over the 7th, drone", url: "https://app.frame.io/assets/kil-7th-sunrise", tags: ["drone", "sunrise", "course flyover", "mountains"], shotType: "Aerial", timeOfDay: "Sunrise", season: "Autumn", owner: "shared", usage: "Rooster showreel and Kilbrannagh organic", reusable: true },
    { id: "fc-2", projectId: "pr-kil-autumn", title: "Prize-giving on the terrace", url: "https://app.frame.io/assets/kil-prizes", tags: ["clubhouse", "players", "people"], shotType: "Handheld", timeOfDay: "Afternoon", season: "Autumn", owner: "client", usage: "Client owns: do not reuse", reusable: false },
    { id: "fc-3", projectId: "pr-rathcoole", title: "Castle approach at golden hour", url: "https://app.frame.io/assets/rathcoole-castle", tags: ["drone", "golden hour", "castle", "hotel"], shotType: "Aerial", timeOfDay: "Golden hour", season: "Autumn", owner: "client", usage: "Client owns; paid media to " + day(300), expires: day(300), reusable: false },
    { id: "fc-4", projectId: "pr-rathcoole", title: "Ball dropping into the cup, macro", url: "https://app.frame.io/assets/rathcoole-cup", tags: ["detail", "players", "slow motion"], shotType: "Macro", timeOfDay: "Morning", season: "Autumn", owner: "rooster", usage: "Rooster owns: reuse for any client", reusable: true },
    { id: "fc-5", projectId: "pr-glenmara", title: "Spa pool, steam, slow push-in", url: "https://drive.google.com/file/d/glenmara-pool", tags: ["spa", "hotel", "detail"], shotType: "Slider", timeOfDay: "Morning", season: "Spring", owner: "client", usage: "Client owns: do not reuse", reusable: false },
    { id: "fc-6", projectId: "pr-glenmara-spring", title: "Lake at dawn with mist", url: "https://drive.google.com/file/d/glenmara-lake", tags: ["landscape", "sunrise", "water"], shotType: "Locked off", timeOfDay: "Sunrise", season: "Spring", owner: "rooster", usage: "Rooster owns: reuse for any client", reusable: true },
    { id: "fc-7", projectId: "pr-harbour", title: "Kinsale harbour boats, drone", url: "https://app.frame.io/assets/harbour-boats", tags: ["drone", "coastal", "town"], shotType: "Aerial", timeOfDay: "Midday", season: "Winter", owner: "shared", usage: "Both may use organically", reusable: true },
    { id: "fc-8", projectId: "pr-leinster", title: "Runners along the seafront (2025)", url: "https://app.frame.io/assets/leinster-2025", tags: ["sport", "players", "coastal"], shotType: "Long lens", timeOfDay: "Morning", season: "Summer", owner: "client", usage: "Event owns: do not reuse", reusable: false, aiTagged: false },
  ]);
  const licences = R<"licences">({ expires: null, projectId: null }, [
    { id: "li-1", projectId: "pr-glenmara", asset: "‘Still Water’ by Aoibh", source: "Soundbed Music Library", kind: "Library, paid social", territories: "Ireland, UK", start: day(-8), expires: day(357) },
    { id: "li-2", projectId: "pr-rathcoole", asset: "‘Long Light’ (premium)", source: "Soundbed Music Library", kind: "Premium, all media", territories: "Worldwide", start: day(-20), expires: day(710) },
    { id: "li-3", projectId: "pr-kil-autumn", asset: "‘First Tee’", source: "Soundbed Music Library", kind: "Library, organic", territories: "Ireland", start: day(-55), expires: day(10) },
  ]);

  /* ---------------------------------------------------------------- */
  /* People                                                            */
  /* ---------------------------------------------------------------- */
  const timeEntries = R<"timeEntries">({ taskId: null, billable: true, note: null }, [
    { id: "te-1", userId: CIAN, projectId: "pr-kil-summer", date: day(-1), hours: 5 },
    { id: "te-2", userId: CIAN, projectId: "pr-leinster", date: day(-1), hours: 3 },
    { id: "te-3", userId: CIAN, projectId: "pr-kil-summer", date: day(-2), hours: 6.5 },
    { id: "te-4", userId: DARRAGH, projectId: "pr-harbour", date: day(-1), hours: 7 },
    { id: "te-5", userId: ORLA, projectId: "pr-rathcoole", date: day(-1), hours: 7.5 },
    { id: "te-6", userId: SINEAD, projectId: "pr-ballyfane", date: day(-1), hours: 6 },
    { id: "te-7", userId: FIONA, projectId: "pr-dunlewey", date: day(-1), hours: 4, note: "Concept routes" },
    { id: "te-8", userId: AIDAN, projectId: "pr-ashgrove", date: day(-2), hours: 1.5, billable: false, note: "Discovery call prep" },
  ]);
  const leave = R<"leave">({ approverId: null, note: null }, [
    { id: "lv-1", userId: DARRAGH, kind: "annual", start: day(15), end: day(19), status: "requested", note: "Family wedding" },
    { id: "lv-2", userId: SINEAD, kind: "annual", start: day(30), end: day(34), status: "approved", approverId: AIDAN },
    { id: "lv-3", userId: CIAN, kind: "training", start: day(9), end: day(9), status: "approved", approverId: AIDAN, note: "Drone A2 CofC course" },
    { id: "lv-4", userId: ORLA, kind: "sick", start: day(-6), end: day(-5), status: "approved", approverId: RUAIRI },
  ]);
  const signatureRequests = R<"signatureRequests">(
    { crewId: null, documentUrl: null, provider: "hub", externalId: null, viewedAt: null, signedAt: null, signedName: null, signerIp: null, note: null, sentAt: null },
    [
      { id: "sr-1", projectId: "pr-kil-summer", clientId: "cl-kilbrannagh", kind: "sow", title: "Statement of work · Summer membership film", signerName: "Aoife Brennan", signerEmail: "aoife.brennan@kilbrannagh.example", status: "signed", token: "seed-signed-kilbrannagh-sow", sentAt: `${day(-26)}T10:00:00.000Z`, viewedAt: `${day(-26)}T11:12:00.000Z`, signedAt: `${day(-25)}T09:30:00.000Z`, signedName: "Aoife Brennan" },
      { id: "sr-2", projectId: "pr-dunlewey", clientId: "cl-dunlewey", kind: "sow", title: "Statement of work · Winter golf breaks", signerName: "Club secretary", signerEmail: "secretary@dunleweybay.example", status: "sent", token: "seed-sent-dunlewey-sow", sentAt: `${day(-3)}T14:00:00.000Z` },
    ],
  );

  const projectLinks = R<"projectLinks">({ kind: "doc" }, [
    { id: "pl-1", projectId: "pr-kil-summer", label: "Membership brief from Aoife", url: "https://drive.google.com/drive/folders/kilbrannagh-summer-brief", kind: "doc" },
    { id: "pl-2", projectId: "pr-kil-summer", label: "Reference: links drone reel", url: "https://vimeo.com/channels/staffpicks", kind: "reference" },
    { id: "pl-3", projectId: "pr-leinster", label: "Race day route map", url: "https://drive.google.com/drive/folders/leinster-route", kind: "asset" },
  ]);
  const A = (id: string, kind: T.Assignment["kind"], personId: string, personName: string, projectId: string, start: number, end: number, hoursPerDay: number, note: string | null = null) =>
    ({ id, kind, personId, personName, projectId, start: day(start), end: day(end), hoursPerDay, note });
  const assignments = R<"assignments">({ note: null }, [
    A("as-1", "staff", CIAN, "Cian Doyle", "pr-kil-summer", 0, 3, 5),
    A("as-2", "staff", CIAN, "Cian Doyle", "pr-leinster", 0, 4, 4),
    A("as-3", "staff", SINEAD, "Sinéad Walsh", "pr-ballyfane", 0, 6, 6),
    A("as-4", "staff", DARRAGH, "Darragh Kenny", "pr-harbour", 0, 2, 5),
    A("as-5", "staff", DARRAGH, "Darragh Kenny", "pr-rathcoole", 0, 4, 3),
    A("as-6", "staff", ORLA, "Orla Hegarty", "pr-rathcoole", 0, 3, 6),
    A("as-7", "staff", FIONA, "Fiona Clarke", "pr-dunlewey", 0, 3, 4),
    A("as-8", "staff", FIONA, "Fiona Clarke", "pr-ballyfane", 2, 6, 3),
    A("as-9", "staff", AIDAN, "Aidan Murphy", "pr-ashgrove", 1, 2, 2),
    A("as-10", "crew", "cr-tom", "Tom Ashworth", "pr-kil-summer", 2, 3, 10),
    A("as-11", "crew", "cr-grainne", "Gráinne Keogh", "pr-kil-summer", 2, 2, 10),
    A("as-12", "crew", "cr-grainne", "Gráinne Keogh", "pr-leinster", 4, 4, 9, "Pencil"),
    A("as-13", "crew", "cr-ronan", "Ronan Fitzgerald", "pr-kil-summer", 2, 3, 10),
    A("as-14", "crew", "cr-maeve", "Maeve Lally", "pr-leinster", 4, 4, 9),
    A("as-15", "kit", "eq-fx6-a", "Sony FX6 (A cam)", "pr-kil-summer", 2, 3, 10),
    A("as-16", "kit", "eq-fx6-a", "Sony FX6 (A cam)", "pr-leinster", 3, 4, 9, "Clash: needs to be back from Kilbrannagh"),
    A("as-17", "kit", "eq-inspire", "DJI Inspire 3", "pr-kil-summer", 2, 2, 10),
  ]);

  /* ---------------------------------------------------------------- */
  /* Agents, approvals, system                                         */
  /* ---------------------------------------------------------------- */
  const agentSettings = R<"agentSettings">({ paused: false }, AGENTS.map((agent) => ({ id: `ag-${agent.id}`, agent: agent.id, level: agent.level, model: agent.model, monthlyBudget: eur(agent.monthlyBudgetCents / 100) })));
  agentSettings.find((setting) => setting.agent === "growth")!.paused = true;

  const run = (id: string, agent: string, offset: number, status: T.AgentRunStatus, cost: number, extra: Partial<T.AgentRun> = {}): Partial<T.AgentRun> & { id: string } => ({
    id,
    agent,
    agentName: AGENTS.find((candidate) => candidate.id === agent)!.name,
    trigger: "schedule",
    date: day(offset),
    startedAt: at(offset, 7),
    finishedAt: at(offset, 7, 1),
    status,
    model: "xai:grok-4",
    mock: false,
    inputRef: null,
    output: null,
    tokens: Math.round(cost * 12000),
    cost: eur(cost),
    approvalId: null,
    requestedBy: null,
    ...extra,
  });
  const agentRuns = R<"agentRuns">({}, [
    ...Array.from({ length: 22 }, (_, i) => run(`ar-digest-${i}`, "digest", -i, "succeeded", 0.18, { output: "Digest sent to 6 people." })),
    run("ar-deck-1", "deck", -6, "succeeded", 1.42, { trigger: "manual", inputRef: "projects/pr-ballyfane", output: "Drafted 13 sections for Ballyfane.", requestedBy: SINEAD }),
    run("ar-deck-2", "deck", -1, "awaiting_approval", 1.37, { trigger: "manual", inputRef: "projects/pr-dunlewey", output: "Drafted 13 sections for Dunlewey Bay.", requestedBy: CIAN, approvalId: "ap-deck" }),
    run("ar-crew-1", "crew-finder", -3, "succeeded", 2.1, { trigger: "manual", inputRef: "crewSearches/srch-1", output: "6 matches across 3 roles.", requestedBy: SINEAD }),
    run("ar-crew-2", "crew-finder", -2, "awaiting_approval", 1.96, { trigger: "manual", inputRef: "projects/pr-kil-summer", output: "Availability email drafted to Ewan Fairley.", requestedBy: CIAN, approvalId: "ap-crew-email" }),
    run("ar-weather-1", "weather", -1, "succeeded", 0.12, { inputRef: "shootDays/sd-kil-2", output: "Day 2 within limits." }),
    run("ar-weather-2", "weather", 0, "awaiting_approval", 0.12, { inputRef: "shootDays/sd-kil-1", output: "Day 1 breaches rain and wind limits: move recommended.", approvalId: "ap-move" }),
    run("ar-weather-3", "weather", 0, "succeeded", 0.11, { inputRef: "shootDays/sd-leinster", output: "Wind above drone limit after 13:00; keep the date." }),
    run("ar-review-1", "review-feedback", -2, "succeeded", 0.64, { trigger: "event", inputRef: "reviewRounds/rr-1", output: "1 editor task from 1 comment." }),
    run("ar-review-2", "review-feedback", -4, "failed", 0.08, { trigger: "event", inputRef: "reviewRounds/rr-4", output: "Frame.io returned a timeout; retried next run." }),
    run("ar-review-3", "review-feedback", -1, "awaiting_approval", 0.58, { trigger: "event", inputRef: "reviewRounds/rr-4", output: "3 editor tasks from 3 comments.", approvalId: "ap-review" }),
    run("ar-estimate-1", "estimate", -9, "succeeded", 0.9, { trigger: "manual", inputRef: "leads/ld-2", output: "Drafted 6 lines for Carrigmore.", requestedBy: AIDAN }),
    run("ar-cs-1", "call-sheet", 0, "awaiting_approval", 0.31, { trigger: "manual", inputRef: "shootDays/sd-kil-1", output: "Call sheet v1 ready for 7 people.", requestedBy: CIAN, approvalId: "ap-callsheet" }),
    run("ar-inv-1", "invoice-chaser", -1, "awaiting_approval", 0.05, { inputRef: "invoices/in-8", output: "Reminder drafted for MAV-1049.", approvalId: "ap-invoice" }),
    run("ar-email-1", "email", 0, "succeeded", 0.22, { output: "Summarised 7 threads, drafted 4 replies." }),
    run("ar-task-1", "task-accuracy", 0, "succeeded", 0.21, { output: "3 tasks look out of date; owners asked to confirm." }),
    run("ar-rem-1", "reminders", 0, "succeeded", 0.04, { output: "5 reminders sent in the hub." }),
    run("ar-growth-1", "growth", -7, "succeeded", 0.33, { output: "Rebooking prompt for Ardmore Head (season starts in 8 weeks)." }),
  ]);

  const approvals = R<"approvals">({ runId: null, recordTable: null, recordId: null, projectId: null, assigneeId: null, status: "pending", decidedBy: null, decidedAt: null, aiGenerated: true, audience: "staff" }, [
    { id: "ap-move", agent: "weather", runId: "ar-weather-2", kind: "move_shoot", title: `Move Kilbrannagh day 1 to ${dmy(5)}`, summary: `Forecast for ${dmy(2)}: heavy showers from 10:00 (80%, limit 60%) and gusts to 31 mph (drone limit 20 mph). The backup date ${dmy(5)} looks dry with light winds. Moving updates the crew holds, call sheet and deck running order, and drafts messages to the crew and Aoife at Kilbrannagh.`, payload: { shootDayId: "sd-kil-1", newDate: day(5), message: `Hi all,\n\nThe forecast for ${dmy(2)} at Kilbrannagh has turned: heavy showers from 10:00 and gusts over 30 mph, which rules out the drone and the course tour.\n\nWe're moving day 1 to our backup date, ${dmy(5)}. Same call time (06:15) and plan. Your hold for the backup date is now confirmed; please reply to confirm you're still good.\n\nThanks,\nCian` }, recordTable: "shootDays", recordId: "sd-kil-1", projectId: "pr-kil-summer", assigneeId: CIAN, createdAt: at(0, 6, 5) },
    { id: "ap-callsheet", agent: "call-sheet", runId: "ar-cs-1", kind: "call_sheet", title: "Send call sheet v1: Kilbrannagh day 1", summary: "Call sheet for 7 people (5 crew, 2 client). Includes the weather warning and the backup date.", payload: { callSheetId: "cs-kil-1", shootDayId: "sd-kil-1", recipients: ["Tom Ashworth", "Gráinne Keogh", "Ronan Fitzgerald", "Maeve Lally", "Ewan Fairley", "Aoife Brennan", "Declan Hughes"] }, recordTable: "callSheets", recordId: "cs-kil-1", projectId: "pr-kil-summer", assigneeId: CIAN },
    { id: "ap-crew-email", agent: "crew-finder", runId: "ar-crew-2", kind: "crew_email", title: "Ask Ewan Fairley to confirm sound for Kilbrannagh", summary: `Ewan's pencil for ${dmy(2)} lapses tomorrow. Draft asks him to confirm or release.`, payload: { to: "ewan.fairley@crew.example", subject: `Kilbrannagh shoot, ${dmy(2)}: can you confirm?`, message: `Hi Ewan,\n\nYou're pencilled for sound on our Kilbrannagh summer film shoot on ${dmy(2)} (backup ${dmy(5)}). Could you confirm by tomorrow so we can lock the crew?\n\nCall is 06:15 at the pro shop; full call sheet to follow.\n\nThanks,\nCian` }, recordTable: "crewBookings", recordId: "cb-7", projectId: "pr-kil-summer", assigneeId: CIAN },
    { id: "ap-review", agent: "review-feedback", runId: "ar-review-3", kind: "review_tasks", title: "3 editor tasks from Harbour House round 1", summary: "Matt's three comments on the Christmas menu reel, grouped into editor tasks for Darragh.", payload: { roundId: "rr-4", tasks: ["Cut the empty dining room shot (00:05)", "Swap to a warmer music track (00:14)", "Remove or blur last year's prices on the menu card (00:21)"], assigneeId: DARRAGH }, recordTable: "reviewRounds", recordId: "rr-4", projectId: "pr-harbour", assigneeId: CIAN },
    { id: "ap-deck", agent: "deck", runId: "ar-deck-2", kind: "deck", title: "Deck first draft: Dunlewey Bay winter breaks", summary: "13 AI-drafted sections from the brief. Approving hands them to the team as AI drafts to edit; nothing goes to the client until a section is shared.", payload: { deckId: "dk-dunlewey" }, recordTable: "decks", recordId: "dk-dunlewey", projectId: "pr-dunlewey", assigneeId: CIAN },
    { id: "ap-invoice", agent: "invoice-chaser", runId: "ar-inv-1", kind: "invoice_reminder", title: "Reminder for MAV-1049 (Harbour House, 15 days overdue)", summary: "Friendly first reminder to Matt Kiernan for €4,450.00.", payload: { invoiceId: "in-8", to: "matt@harbourhouse.example", subject: "Invoice MAV-1049", message: "Hi Matt,\n\nA quick note that invoice MAV-1049 for €4,450.00 (Christmas dining reels, deposit) was due 15 days ago. Could you let us know when it's scheduled for payment? A copy is attached.\n\nMany thanks,\nRuairí" }, recordTable: "invoices", recordId: "in-8", projectId: "pr-harbour", audience: "leadership", assigneeId: RUAIRI },
    { id: "ap-fi", agent: null, kind: "freelancer_invoice", title: "Approve Tom Ashworth's invoice TA-035 (€650.00)", summary: "Camera operator, 1 day on the Harbour House shoot. Matches the booking.", payload: { freelancerInvoiceId: "fi-4" }, recordTable: "freelancerInvoices", recordId: "fi-4", projectId: "pr-harbour", audience: "leadership", aiGenerated: false },
    { id: "ap-leave", agent: null, kind: "status_change", title: "Leave request: Darragh Kenny", summary: `Annual leave ${dmy(15)} to ${dmy(19)} (family wedding). No shoots that week; the Rathcoole cut-downs are due before.`, payload: { leaveId: "lv-1" }, recordTable: "leave", recordId: "lv-1", audience: "leadership", aiGenerated: false },
    { id: "ap-growth", agent: "growth", kind: "email", title: "Rebooking: Ardmore Head season launch", summary: "Their season starts in about eight weeks. Draft email offers an Eagle package with last year's dates.", payload: { to: "secretary@ardmorehead.example", subject: "Your season launch film", message: "Hi there,\n\nWith the new season about eight weeks away, we'd love to get your launch film in the diary. Last year's dates worked well; shall we pencil the same week?\n\nBest,\nAidan" }, recordTable: "leads", recordId: "ld-9", audience: "leadership", status: "rejected", decidedBy: AIDAN, decidedAt: at(-6) },
  ]);

  const notifications = R<"notifications">({ readAt: null, body: null, href: null, aiGenerated: false }, [
    { id: "nt-1", userId: CIAN, kind: "weather", title: "Bad forecast for Kilbrannagh day 1", body: "Rain 80% and gusts to 31 mph. Weather watch recommends moving to the backup date.", href: "/production/sd-kil-1", aiGenerated: true },
    { id: "nt-2", userId: CIAN, kind: "approval", title: "Call sheet v1 ready to review", body: "Kilbrannagh day 1, 7 recipients.", href: "/approvals", aiGenerated: true },
    { id: "nt-3", userId: CIAN, kind: "review", title: "Matt Kiernan requested changes", body: "Christmas menu reel, round 1: 3 comments.", href: "/reviews/rr-4" },
    { id: "nt-4", userId: CIAN, kind: "overdue", title: "Chase music licence for dining reels is 4 days overdue", href: "/projects/pr-harbour?tab=tasks", aiGenerated: true },
    { id: "nt-5", userId: CIAN, kind: "mention", title: "Fiona mentioned you on the Dunlewey deck", body: "“@Cian can we get the lodge fire lit for the evening shots?”", href: "/projects/pr-dunlewey?tab=deck", readAt: at(-1) },
    { id: "nt-6", userId: AIDAN, kind: "approval", title: "Invoice reminder ready for MAV-1049", body: "Harbour House, 15 days overdue.", href: "/approvals", aiGenerated: true },
    { id: "nt-7", userId: AIDAN, kind: "system", title: "Rathcoole is forecast 9% over budget", body: "Post costs are running over. See the budget tab.", href: "/projects/pr-rathcoole?tab=budget" },
    { id: "nt-8", userId: AIDAN, kind: "approval", title: "Darragh Kenny requested leave", href: "/people" },
    { id: "nt-9", userId: TOM, kind: "reminder", title: "Two holds waiting for your answer", body: "Dunlewey Bay and Ballyfane Links.", href: "/portal/crew" },
    { id: "nt-10", userId: AOIFE, kind: "review", title: "Cut 2 of the reopening reel is ready", href: "/portal/client/reviews" },
    { id: "nt-11", userId: DARRAGH, kind: "reminder", title: "Cut 1 of dining reels is due tomorrow", href: "/post", aiGenerated: true },
  ]);

  const comments = R<"comments">({ mentions: [], audience: "internal", projectId: null }, [
    { id: "cm-1", recordTable: "projects", recordId: "pr-kil-summer", projectId: "pr-kil-summer", authorId: AIDAN, authorName: "Aidan Murphy", body: "If we move day 1, let's keep the interview slot on day 2 so Declan isn't asked twice." },
    { id: "cm-2", recordTable: "projects", recordId: "pr-kil-summer", projectId: "pr-kil-summer", authorId: CIAN, authorName: "Cian Doyle", body: "Agreed. Aoife's fine with either date; she just needs 24 hours' notice for the members' email." },
    { id: "cm-3", recordTable: "deckSections", recordId: "ds-dk-kil-summer-concepts", projectId: "pr-kil-summer", authorId: AOIFE, authorName: "Aoife Brennan", body: "Route A is lovely. Could we include a little of Route B, the welcome in the clubhouse?", audience: "client" },
    { id: "cm-4", recordTable: "deckSections", recordId: "ds-dk-kil-summer-concepts", projectId: "pr-kil-summer", authorId: FIONA, authorName: "Fiona Clarke", body: "Yes: we'll close the hero film on the terrace welcome. Updated the route.", audience: "client" },
    { id: "cm-5", recordTable: "deckSections", recordId: "ds-dk-dunlewey-running_order", projectId: "pr-dunlewey", authorId: FIONA, authorName: "Fiona Clarke", body: "@Cian can we get the lodge fire lit for the evening shots?", mentions: [CIAN] },
    { id: "cm-6", recordTable: "tasks", recordId: "t-4", projectId: "pr-leinster", authorId: CIAN, authorName: "Cian Doyle", body: "Council say the permit comes through Thursday. Gráinne is holding the date." },
    { id: "cm-7", recordTable: "projects", recordId: "pr-rathcoole", projectId: "pr-rathcoole", authorId: SINEAD, authorName: "Sinéad Walsh", body: "Grade took an extra day; we'll absorb it, but flagging for the retro." },
  ]);

  const savedViews = R<"savedViews">({ shared: true }, [
    { id: "sv-1", userId: AIDAN, tableKey: "shootDays", name: "My shoots this week", config: { filter: { mine: true }, view: "calendar" } },
    { id: "sv-2", userId: SINEAD, tableKey: "deliverables", name: "Post by editor", config: { view: "kanban", groupBy: "editorId" } },
  ]);

  const sunday = (weeksAgo: number) => {
    const d = new Date(`${day(0)}T12:00:00Z`);
    const back = d.getUTCDay() + weeksAgo * 7;
    return { date: day(-back), at: at(-back, 2, 0) };
  };
  const backups = R<"backups">({ kind: "weekly", note: null }, [0, 1, 2, 3, 4, 5].map((w) => {
    const s = sunday(w);
    const failed = w === 3;
    return {
      id: `bk-${w}`,
      runAt: s.at,
      status: failed ? "failed" : "succeeded",
      sizeMb: Math.round((412 - w * 9.5) * 10) / 10,
      tables: 66,
      rows: 18240 - w * 410,
      checksum: failed ? null : `sha256:${(0x9a3f00 + w * 4099).toString(16)}…`,
      driveUrl: failed ? null : `https://drive.google.com/drive/folders/backup-${s.date}`,
      secondCopyUrl: failed ? null : `https://drive.google.com/drive/folders/backup-locked-${s.date}`,
      verified: !failed,
      note: failed ? "Drive upload timed out; re-run manually the same morning (see next row)." : null,
    } as Partial<T.Backup> & { id: string };
  }));
  backups.splice(4, 0, { ...backups[3], id: "bk-3b", kind: "manual", status: "succeeded", verified: true, checksum: "sha256:9a4b2e…", driveUrl: "https://drive.google.com/drive/folders/backup-manual", secondCopyUrl: "https://drive.google.com/drive/folders/backup-manual-locked", note: "Manual re-run after the failed Sunday job.", runAt: new Date(new Date(backups[3].runAt).getTime() + 6 * 3600_000).toISOString() });

  const restoreTests = R<"restoreTests">({ backupId: null, note: null }, [
    { id: "rt-1", date: day(-64), byName: "Ruairí Byrne", result: "passed", note: "Restored to a test copy; row counts matched." },
    { id: "rt-2", date: day(-155), byName: "Ruairí Byrne", result: "passed" },
  ]);

  const integrations = R<"integrations">({ lastSyncAt: null, error: null, status: "not_connected" }, [
    { id: "ig-google", key: "google", name: "Google Workspace", purpose: "Sign-in, Gmail, Calendar and Drive", envKeys: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] },
    { id: "ig-frameio", key: "frameio", name: "Frame.io", purpose: "Review rounds, versions and comments", envKeys: ["FRAMEIO_CLIENT_ID", "FRAMEIO_CLIENT_SECRET"] },
    { id: "ig-xero", key: "xero", name: "Xero", purpose: "Invoices, payments and supplier bills", envKeys: ["XERO_CLIENT_ID", "XERO_CLIENT_SECRET"] },
    { id: "ig-monday", key: "monday", name: "Monday.com", purpose: "Import boards and sync while the team moves over", envKeys: ["MONDAY_API_TOKEN"] },
    { id: "ig-maps", key: "maps", name: "Google Maps", purpose: "Golf club locations and crew distances", envKeys: ["GOOGLE_MAPS_API_KEY"] },
    { id: "ig-weather", key: "weather", name: "Weather", purpose: "Forecasts for shoot days", envKeys: [] },
    { id: "ig-slack", key: "slack", name: "Slack", purpose: "Approvals and weather alerts in a team channel", envKeys: ["SLACK_WEBHOOK_URL"] },
    { id: "ig-esign", key: "esign", name: "E-signature", purpose: "Estimates, SOWs and crew agreements", envKeys: ["DROPBOX_SIGN_API_KEY"] },
    { id: "ig-xai", key: "xai", name: "xAI Grok", purpose: "The model behind every agent", envKeys: ["XAI_API_KEY"] },
  ]);

  const content = buildContent({ day, at, dmy, stamp });

  return {
    profiles,
    staffRates,
    clients,
    contacts,
    leads,
    estimates,
    estimateLines,
    rateCard,
    packages,
    packagePrices,
    caseStudies,
    pitches,
    projects,
    projectFinancials,
    budgetLines,
    tasks,
    checkIns,
    briefs,
    decks,
    deckSections,
    shots,
    locations,
    shootDays,
    weatherChecks,
    callSheets,
    callSheetConfirmations: confirmations,
    offloadLogs,
    incidents,
    equipment,
    kitBookings,
    crew,
    crewRates,
    crewAvailability,
    crewBookings,
    crewSearches,
    crewSearchResults,
    suppliers,
    deliverables,
    reviewRounds,
    reviewComments,
    footageClips,
    licences,
    invoices,
    billingMilestones,
    freelancerInvoices,
    purchaseOrders,
    expenses,
    usageBuyouts,
    contracts,
    clientFeedback,
    timeEntries,
    leave,
    assignments,
    projectLinks,
    projectFiles: [],
    callSheetTemplates: [],
    signatureRequests,
    knowledgeDocs: content.knowledgeDocs,
    emailThreads: content.emailThreads,
    agentRuns,
    agentSettings,
    customAgents: [],
    approvals,
    notifications,
    activityLog: content.activityLog,
    comments,
    savedViews,
    customOptions: [],
    workspaceSettings: [],
    backups,
    integrations,
    restoreTests,
  };
}
