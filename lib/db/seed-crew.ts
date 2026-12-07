import type { Crew, CrewRate, Money } from "./types";
import { eur, gbp } from "./seed-helpers";

/**
 * About forty freelance crew across Ireland and the UK. Every person here is
 * invented; email domains use the reserved `.example` TLD.
 */

export const TOWNS: Record<string, { lat: number; lng: number; uk?: boolean }> = {
  Dublin: { lat: 53.3498, lng: -6.2603 },
  Bray: { lat: 53.2028, lng: -6.0983 },
  Wicklow: { lat: 52.9808, lng: -6.0446 },
  Wexford: { lat: 52.3369, lng: -6.4633 },
  Kilkenny: { lat: 52.6541, lng: -7.2448 },
  Waterford: { lat: 52.2593, lng: -7.1101 },
  Cork: { lat: 51.8985, lng: -8.4756 },
  Kinsale: { lat: 51.7059, lng: -8.5222 },
  Killarney: { lat: 52.0599, lng: -9.5044 },
  Tralee: { lat: 52.2713, lng: -9.7026 },
  Limerick: { lat: 52.6638, lng: -8.6267 },
  Galway: { lat: 53.2707, lng: -9.0568 },
  Westport: { lat: 53.8008, lng: -9.5232 },
  Sligo: { lat: 54.2766, lng: -8.4761 },
  Letterkenny: { lat: 54.9558, lng: -7.7342 },
  Athlone: { lat: 53.4239, lng: -7.9407 },
  Drogheda: { lat: 53.7179, lng: -6.3561 },
  Navan: { lat: 53.6528, lng: -6.6814 },
  Naas: { lat: 53.2159, lng: -6.6669 },
  Belfast: { lat: 54.5973, lng: -5.9301, uk: true },
  Derry: { lat: 54.9966, lng: -7.3086, uk: true },
  Newcastle: { lat: 54.2167, lng: -5.8917, uk: true },
  Glasgow: { lat: 55.8642, lng: -4.2518, uk: true },
  "St Andrews": { lat: 56.3398, lng: -2.7967, uk: true },
  Edinburgh: { lat: 55.9533, lng: -3.1883, uk: true },
  Manchester: { lat: 53.4808, lng: -2.2426, uk: true },
  Liverpool: { lat: 53.4084, lng: -2.9916, uk: true },
  London: { lat: 51.5072, lng: -0.1276, uk: true },
};

type CrewSeed = {
  id: string;
  name: string;
  role: string;
  also?: string[];
  town: keyof typeof TOWNS;
  rating: number;
  kit: string[];
  experience: string[];
  docs?: Crew["docsStatus"];
  radius?: number;
  rate: number;
};

const SEEDS: CrewSeed[] = [
  { id: "cr-tom", name: "Tom Ashworth", role: "Camera operator", also: ["B camera"], town: "Bray", rating: 4.8, kit: ["Sony FX6", "Sigma cine primes"], experience: ["Golf", "Hospitality"], rate: 650 },
  { id: "cr-grainne", name: "Gráinne Keogh", role: "Drone pilot", town: "Wicklow", rating: 4.9, kit: ["DJI Inspire 3", "IAA STS licence"], experience: ["Golf", "Sport"], rate: 750 },
  { id: "cr-ewan", name: "Ewan Fairley", role: "Sound recordist", town: "Belfast", rating: 4.6, kit: ["Sound Devices 833", "Wireless lavs"], experience: ["Sport", "Interviews"], rate: 480 },
  { id: "cr-maeve", name: "Maeve Lally", role: "Camera assistant", town: "Dublin", rating: 4.5, kit: ["Follow focus", "Monitor"], experience: ["Hospitality"], rate: 350 },
  { id: "cr-ronan", name: "Ronan Fitzgerald", role: "Director of photography", also: ["Camera operator"], town: "Dublin", rating: 4.9, kit: ["ARRI Alexa Mini LF", "Lighting van"], experience: ["Golf", "Commercials"], rate: 950 },
  { id: "cr-siobhan", name: "Siobhán Carey", role: "Photographer", town: "Naas", rating: 4.7, kit: ["Canon R5", "Profoto B10"], experience: ["Golf", "Hospitality"], rate: 600 },
  { id: "cr-killian", name: "Killian Moran", role: "Director", town: "Dublin", rating: 4.8, kit: [], experience: ["Golf", "Brand films"], rate: 1100 },
  { id: "cr-aisling", name: "Aisling Duffy", role: "Shooter/editor", town: "Drogheda", rating: 4.4, kit: ["Sony FX3", "Gimbal"], experience: ["Social", "Hospitality"], rate: 520 },
  { id: "cr-padraig", name: "Pádraig Nolan", role: "Drone pilot", town: "Kilkenny", rating: 4.3, kit: ["DJI Mavic 3 Cine", "IAA STS licence"], experience: ["Golf"], rate: 600 },
  { id: "cr-clodagh", name: "Clodagh Hennessy", role: "Hair & make-up", town: "Dublin", rating: 4.6, kit: [], experience: ["Hospitality", "Interviews"], rate: 400 },
  { id: "cr-dara", name: "Dara Quinlan", role: "Gaffer", town: "Navan", rating: 4.5, kit: ["Aputure 600d kit", "Generator"], experience: ["Commercials"], rate: 520 },
  { id: "cr-eimear", name: "Eimear Flood", role: "Producer", town: "Dublin", rating: 4.7, kit: [], experience: ["Sport", "Events"], rate: 550 },
  { id: "cr-fionn", name: "Fionn Barry", role: "Camera operator", town: "Cork", rating: 4.6, kit: ["RED Komodo", "Easyrig"], experience: ["Sport", "Golf"], rate: 600 },
  { id: "cr-niall", name: "Niall Crowley", role: "Sound recordist", town: "Cork", rating: 4.4, kit: ["Zoom F8n", "Boom kit"], experience: ["Hospitality"], rate: 420 },
  { id: "cr-roisin", name: "Róisín Kiely", role: "Drone pilot", town: "Kinsale", rating: 4.7, kit: ["DJI Inspire 2", "Night waiver"], experience: ["Hospitality", "Coastal"], rate: 650 },
  { id: "cr-cathal", name: "Cathal Ó Súilleabháin", role: "Director of photography", town: "Killarney", rating: 4.8, kit: ["Sony Venice 2", "Cine lenses"], experience: ["Golf", "Landscape"], rate: 900 },
  { id: "cr-una", name: "Úna Brosnan", role: "Camera assistant", town: "Tralee", rating: 4.2, kit: ["Focus kit"], experience: ["Golf"], rate: 320 },
  { id: "cr-sean", name: "Seán Mulcahy", role: "Photographer", town: "Limerick", rating: 4.5, kit: ["Nikon Z9"], experience: ["Sport"], rate: 550 },
  { id: "cr-orlaith", name: "Orlaith Geraghty", role: "Shooter/editor", town: "Galway", rating: 4.6, kit: ["Sony FX6", "Drone (A2 CofC)"], experience: ["Golf", "Hospitality"], rate: 540 },
  { id: "cr-colm", name: "Colm Tierney", role: "Camera operator", town: "Galway", rating: 4.3, kit: ["Canon C70"], experience: ["Events"], rate: 520 },
  { id: "cr-brid", name: "Bríd Mannion", role: "Sound recordist", town: "Westport", rating: 4.5, kit: ["Sound Devices MixPre-10"], experience: ["Interviews"], rate: 430 },
  { id: "cr-diarmuid", name: "Diarmuid Gallen", role: "Drone pilot", town: "Sligo", rating: 4.4, kit: ["DJI Mavic 3 Pro"], experience: ["Coastal", "Golf"], rate: 580 },
  { id: "cr-ciara", name: "Ciara McGlinchey", role: "Camera operator", also: ["Shooter/editor"], town: "Letterkenny", rating: 4.7, kit: ["Sony FX6"], experience: ["Golf", "Hospitality"], rate: 560 },
  { id: "cr-oisin", name: "Oisín Doherty", role: "Camera assistant", town: "Derry", rating: 4.1, kit: [], experience: ["Sport"], rate: 300, docs: "missing" },
  { id: "cr-lorcan", name: "Lorcan Kavanagh", role: "Grip", town: "Wexford", rating: 4.3, kit: ["Slider", "Jib"], experience: ["Commercials"], rate: 380 },
  { id: "cr-aoibheann", name: "Aoibheann Power", role: "1st AD", town: "Waterford", rating: 4.6, kit: [], experience: ["Commercials", "Events"], rate: 500 },
  { id: "cr-tadhg", name: "Tadhg Furlong", role: "Gaffer", town: "Wexford", rating: 4.2, kit: ["Lighting kit"], experience: ["Hospitality"], rate: 480, docs: "expiring" },
  { id: "cr-ferdia", name: "Ferdia Lyons", role: "Director", town: "Athlone", rating: 4.5, kit: [], experience: ["Sport", "Documentary"], rate: 950 },
  { id: "cr-hannah", name: "Hannah Moffat", role: "Director of photography", town: "Belfast", rating: 4.7, kit: ["ARRI Amira"], experience: ["Golf", "Commercials"], rate: 850 },
  { id: "cr-james", name: "James Rutherford", role: "Drone pilot", town: "Newcastle", rating: 4.8, kit: ["DJI Inspire 3", "CAA GVC"], experience: ["Golf", "Links courses"], rate: 700 },
  { id: "cr-isla", name: "Isla Drummond", role: "Camera operator", town: "St Andrews", rating: 4.8, kit: ["Sony FX9", "Long lenses"], experience: ["Golf", "Tournaments"], rate: 620 },
  { id: "cr-callum", name: "Callum Baird", role: "Sound recordist", town: "Glasgow", rating: 4.4, kit: ["Sound Devices 888"], experience: ["Sport"], rate: 450 },
  { id: "cr-freya", name: "Freya Lindsay", role: "Photographer", town: "Edinburgh", rating: 4.6, kit: ["Leica SL2"], experience: ["Hospitality", "Golf"], rate: 580 },
  { id: "cr-rhys", name: "Rhys Pritchard", role: "Shooter/editor", town: "Manchester", rating: 4.3, kit: ["Sony FX3"], experience: ["Social", "Sport"], rate: 480 },
  { id: "cr-amara", name: "Amara Okafor", role: "Director", town: "London", rating: 4.9, kit: [], experience: ["Brand films", "Hospitality"], rate: 1200 },
  { id: "cr-oliver", name: "Oliver Pennington", role: "Director of photography", town: "London", rating: 4.6, kit: ["RED V-Raptor"], experience: ["Commercials"], rate: 1000 },
  { id: "cr-megan", name: "Megan Hughes", role: "Camera assistant", town: "Liverpool", rating: 4.4, kit: ["Focus kit"], experience: ["Sport"], rate: 330 },
  { id: "cr-darren", name: "Darren Coyle", role: "Gaffer", town: "Dublin", rating: 4.0, kit: [], experience: ["Events"], rate: 450 },
  { id: "cr-lisa", name: "Lisa Brennock", role: "Editor", town: "Dublin", rating: 4.7, kit: ["Avid", "Resolve"], experience: ["Golf", "Hospitality"], rate: 450 },
  { id: "cr-kevin", name: "Kevin Mangan", role: "Colourist", town: "Dublin", rating: 4.8, kit: ["Resolve suite"], experience: ["Commercials"], rate: 600 },
];

const slug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, ".")
    .replace(/^\.|\.$/g, "");

export function buildCrew(stamp: string, createdBy: string, tomUserId: string, accessExpires: string): { crew: Crew[]; crewRates: CrewRate[] } {
  const crew: Crew[] = SEEDS.map((seed) => {
    const town = TOWNS[seed.town];
    return {
      id: seed.id,
      createdAt: stamp,
      updatedAt: stamp,
      createdBy,
      updatedBy: createdBy,
      actorType: "person",
      userId: seed.id === "cr-tom" ? tomUserId : null,
      name: seed.name,
      role: seed.role,
      roles: [seed.role, ...(seed.also ?? [])],
      baseTown: seed.town,
      lat: town.lat,
      lng: town.lng,
      travelRadiusMiles: seed.radius ?? (town.uk ? 200 : 120),
      email: `${slug(seed.name)}@crew.example`,
      phone: town.uk ? `+44 7700 9${String(SEEDS.indexOf(seed)).padStart(5, "0")}` : `+353 87 55${String(SEEDS.indexOf(seed)).padStart(5, "0")}`,
      kit: seed.kit,
      showreelUrl: `https://vimeo.com/showcase/${slug(seed.name).replace(/\./g, "-")}`,
      rating: seed.rating,
      docsStatus: seed.docs ?? "complete",
      experience: seed.experience,
      source: "Crew database",
      gdprConsent: true,
      accessExpires: seed.id === "cr-tom" ? accessExpires : null,
    };
  });
  const crewRates: CrewRate[] = SEEDS.map((seed) => {
    const uk = TOWNS[seed.town].uk;
    const dayRate: Money = uk ? gbp(Math.round(seed.rate * 0.86)) : eur(seed.rate);
    return {
      id: `rate-${seed.id}`,
      createdAt: stamp,
      updatedAt: stamp,
      createdBy,
      updatedBy: createdBy,
      actorType: "person",
      crewId: seed.id,
      dayRate,
    };
  });
  return { crew, crewRates };
}

/** Freelancers found on the web for crew searches (published business details only). */
export const WEB_CREW = [
  { name: "Mairéad Kinsella", role: "Drone pilot", town: "Arklow", lat: 52.7977, lng: -6.1599, url: "https://www.example.com/aerial/kinsella", experience: "Coastal and golf aerials, IAA STS licence listed" },
  { name: "Barry Twomey", role: "Sound recordist", town: "Greystones", lat: 53.1440, lng: -6.0640, url: "https://www.example.com/sound/twomey", experience: "Sports interviews; kit list on site" },
  { name: "Gavin Prendergast", role: "Camera assistant", town: "Carlow", lat: 52.8408, lng: -6.9261, url: "https://www.example.com/crew/prendergast", experience: "Commercial AC; no golf credits found" },
  { name: "Leah Corcoran", role: "Photographer", town: "Enniskerry", lat: 53.1928, lng: -6.1700, url: "https://www.example.com/photo/corcoran", experience: "Hotel and resort stills" },
];
