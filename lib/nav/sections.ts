import type { Role } from "@/lib/auth/roles";

/**
 * Every section of the sitemap (docs/sitemap-index.md) with its route, who
 * gets it in the left nav (docs/roles-permissions.md) and when it is built
 * (docs/build-plan.md). Portal pages are listed separately below.
 *
 * Nav visibility is a convenience, not a permission: the database enforces
 * access with row-level security, and every page re-checks the role on the
 * server before rendering.
 */

export type IconName =
  | "home"
  | "inbox"
  | "briefcase"
  | "folder"
  | "calendarRange"
  | "clapperboard"
  | "film"
  | "library"
  | "messageSquare"
  | "users"
  | "wallet"
  | "chartLine"
  | "contact"
  | "bookOpen"
  | "settings"
  | "map"
  | "fileText"
  | "send"
  | "receipt"
  | "calendarCheck"
  | "idCard"
  | "presentation"
  | "package";

export type Delivery = {
  /** 0 = interview demo, 1 = MVP, 2 = scale, 3 = AI studio. */
  phase: 0 | 1 | 2 | 3;
  /** Phase 0 milestones that build it, e.g. ["M5", "M6"]. */
  milestones: string[];
  note?: string;
};

export type NavGroup = "Work" | "Make" | "Business" | "Studio";

export type Section = {
  id: string;
  title: string;
  href: string;
  icon: IconName;
  group: NavGroup;
  /** docs/modules/<module>.md */
  module: string;
  /** One line for the page header. */
  summary: string;
  roles: Role[];
  delivery: Delivery;
};

const STAFF: Role[] = ["leadership", "employee"];
/** The Business group (Clients & sales, Finance, Reports, People) is Leadership & Ops only: decided 07/12/2026. */
const LEADERSHIP_ONLY: Role[] = ["leadership"];

export const SECTIONS: readonly Section[] = [
  {
    id: "home",
    title: "Home",
    href: "/home",
    icon: "home",
    group: "Work",
    module: "02-home",
    summary: "Your day at a glance: priorities, meetings, shoots and everything waiting on you.",
    roles: STAFF,
    delivery: { phase: 0, milestones: ["M11"] },
  },
  {
    id: "inbox",
    title: "Inbox",
    href: "/inbox",
    icon: "inbox",
    group: "Work",
    module: "03-inbox",
    summary: "Gmail threads linked to clients and projects, with drafted replies for you to edit and send.",
    roles: STAFF,
    delivery: { phase: 1, milestones: [] },
  },
  {
    id: "projects",
    title: "Projects",
    href: "/projects",
    icon: "folder",
    group: "Work",
    module: "05-projects",
    summary: "Every project from template to wrap: tasks, phases, the live deck and crew search.",
    roles: STAFF,
    delivery: { phase: 0, milestones: ["M5", "M6", "M7"] },
  },
  {
    id: "resource-planner",
    title: "Resource planner",
    href: "/resource-planner",
    icon: "calendarRange",
    group: "Work",
    module: "05b-resource-planner",
    summary: "Who's on what this week across staff, regular freelancers and kit.",
    roles: STAFF,
    delivery: { phase: 1, milestones: [], note: "The capacity check before quoting arrives with Sales in M4." },
  },
  {
    id: "production",
    title: "Production",
    href: "/production",
    icon: "clapperboard",
    group: "Make",
    module: "06-production",
    summary: "Briefs, shot lists, shoot days, weather, backup dates and call sheets.",
    roles: STAFF,
    delivery: { phase: 0, milestones: ["M8"] },
  },
  {
    id: "post",
    title: "Post & deliverables",
    href: "/post",
    icon: "film",
    group: "Make",
    module: "07-post-deliverables",
    summary: "The edit board, internal review gate and deliverables matrix.",
    roles: STAFF,
    delivery: { phase: 0, milestones: ["M9"] },
  },
  {
    id: "reviews",
    title: "Reviews",
    href: "/reviews",
    icon: "messageSquare",
    group: "Make",
    module: "08-reviews",
    summary: "Client review rounds in Frame.io, with comments turned into editor tasks.",
    roles: STAFF,
    delivery: { phase: 0, milestones: ["M9"] },
  },
  {
    id: "footage",
    title: "Footage library",
    href: "/footage",
    icon: "library",
    group: "Make",
    module: "07b-footage-library",
    summary: "Search past footage across every project, with usage rights on every clip.",
    roles: STAFF,
    delivery: { phase: 2, milestones: [] },
  },
  {
    id: "crew",
    title: "Crew & talent",
    href: "/crew",
    icon: "users",
    group: "Make",
    module: "09-crew-talent",
    summary: "The freelance crew database, availability and holds, and crew search by location.",
    roles: STAFF,
    delivery: { phase: 0, milestones: ["M7"] },
  },
  {
    id: "sales",
    title: "Clients & sales",
    href: "/sales",
    icon: "briefcase",
    group: "Business",
    module: "04-clients-sales-crm",
    summary: "Clients, brands and the sales pipeline, from first enquiry to won work.",
    roles: LEADERSHIP_ONLY,
    delivery: { phase: 0, milestones: ["M4"] },
  },
  {
    id: "finance",
    title: "Finance",
    href: "/finance",
    icon: "wallet",
    group: "Business",
    module: "10-finance",
    summary: "Money in and money out: invoices, billing, payables and expenses.",
    roles: LEADERSHIP_ONLY,
    delivery: { phase: 0, milestones: ["M10"] },
  },
  {
    id: "reports",
    title: "Reports",
    href: "/reports",
    icon: "chartLine",
    group: "Business",
    module: "11-reports",
    summary: "Project health, pipeline, AI return on investment and creative ops KPIs.",
    roles: LEADERSHIP_ONLY,
    delivery: { phase: 0, milestones: ["M12"] },
  },
  {
    id: "people",
    title: "People",
    href: "/people",
    icon: "contact",
    group: "Business",
    module: "12-people-hr",
    summary: "The team directory, leave and timesheets.",
    roles: LEADERSHIP_ONLY,
    delivery: { phase: 1, milestones: [] },
  },
  {
    id: "knowledge",
    title: "Knowledge & templates",
    href: "/knowledge",
    icon: "bookOpen",
    group: "Studio",
    module: "13-knowledge-templates",
    summary: "SOPs, templates and the knowledge base agents use to write in Rooster's style.",
    roles: STAFF,
    delivery: { phase: 2, milestones: [] },
  },
  {
    id: "admin",
    title: "Admin",
    href: "/admin",
    icon: "settings",
    group: "Studio",
    module: "16-admin",
    summary: "Agents and approvals, integrations, users and access, backups and demo mode.",
    roles: LEADERSHIP_ONLY,
    delivery: { phase: 0, milestones: ["M3", "M12"] },
  },
];

export const NAV_GROUPS: readonly NavGroup[] = ["Work", "Make", "Business", "Studio"];

export function sectionById(id: string): Section {
  const section = SECTIONS.find((candidate) => candidate.id === id);
  if (!section) throw new Error(`Unknown section ${id}`);
  return section;
}

export function sectionsForRole(role: Role): Section[] {
  return SECTIONS.filter((section) => section.roles.includes(role));
}

export function canSeeSection(role: Role, id: string): boolean {
  return sectionById(id).roles.includes(role);
}

/* ------------------------------------------------------------------ */
/* Portals                                                             */
/* ------------------------------------------------------------------ */

export type PortalPage = {
  id: string;
  title: string;
  href: string;
  icon: IconName;
  summary: string;
  /** docs/modules file and the feature names (column 2) this page will hold. */
  module: string;
  features: string[];
  delivery: Delivery;
};

export const CLIENT_PORTAL: readonly PortalPage[] = [
  {
    id: "overview",
    title: "My projects",
    href: "/portal/client",
    icon: "folder",
    summary: "Status, timeline and the next milestone for each of your projects.",
    module: "14-client-portal",
    features: ["My projects", "AI assistant"],
    delivery: { phase: 0, milestones: ["M6", "M9"] },
  },
  {
    id: "brief",
    title: "Submit a brief",
    href: "/portal/client/brief",
    icon: "send",
    summary: "Tell us what you need and we'll come back with ideas and an estimate.",
    module: "14-client-portal",
    features: ["Submit a brief"],
    delivery: { phase: 2, milestones: [] },
  },
  {
    id: "deck",
    title: "Project deck",
    href: "/portal/client/deck",
    icon: "presentation",
    summary: "Your version of the project deck. Comment on and approve each section.",
    module: "14-client-portal",
    features: ["Project deck"],
    delivery: { phase: 0, milestones: ["M6"] },
  },
  {
    id: "reviews",
    title: "Reviews",
    href: "/portal/client/reviews",
    icon: "messageSquare",
    summary: "Review cuts and approve estimates, treatments and finals.",
    module: "14-client-portal",
    features: ["Reviews & approvals"],
    delivery: { phase: 0, milestones: ["M9"] },
  },
  {
    id: "deliverables",
    title: "Deliverables",
    href: "/portal/client/deliverables",
    icon: "package",
    summary: "Final files for every platform, ready to download.",
    module: "14-client-portal",
    features: ["Deliverables & downloads"],
    delivery: { phase: 0, milestones: ["M9"] },
  },
  {
    id: "invoices",
    title: "Invoices",
    href: "/portal/client/invoices",
    icon: "receipt",
    summary: "Your invoices and their status.",
    module: "14-client-portal",
    features: ["Invoices"],
    delivery: { phase: 0, milestones: ["M10"] },
  },
];

export const CREW_PORTAL: readonly PortalPage[] = [
  {
    id: "jobs",
    title: "My jobs",
    href: "/portal/crew",
    icon: "clapperboard",
    summary: "Your shoots, call sheets and holds to confirm or decline.",
    module: "15-freelancer-portal",
    features: ["My jobs & call sheets"],
    delivery: { phase: 0, milestones: ["M8"] },
  },
  {
    id: "deck",
    title: "Shoot-day deck",
    href: "/portal/crew/deck",
    icon: "presentation",
    summary: "Running order, shot list, contacts and the map for the day, on your phone.",
    module: "15-freelancer-portal",
    features: ["Shoot-day deck"],
    delivery: { phase: 0, milestones: ["M6"] },
  },
  {
    id: "availability",
    title: "Availability",
    href: "/portal/crew/availability",
    icon: "calendarCheck",
    summary: "Keep your availability up to date so producers can pencil you in.",
    module: "15-freelancer-portal",
    features: ["My availability"],
    delivery: { phase: 2, milestones: [] },
  },
  {
    id: "invoices",
    title: "Invoices",
    href: "/portal/crew/invoices",
    icon: "receipt",
    summary: "Invoice against a booking and see when you'll be paid.",
    module: "15-freelancer-portal",
    features: ["Submit invoice"],
    delivery: { phase: 0, milestones: ["M10"] },
  },
  {
    id: "profile",
    title: "Profile",
    href: "/portal/crew/profile",
    icon: "idCard",
    summary: "Your kit, showreel and documents.",
    module: "15-freelancer-portal",
    features: ["Profile & documents"],
    delivery: { phase: 2, milestones: [] },
  },
];

export const PHASE_LABELS: Record<Delivery["phase"], string> = {
  0: "Phase 0 · Interview demo",
  1: "Phase 1 · MVP",
  2: "Phase 2 · Scale",
  3: "Phase 3 · AI studio",
};

/** Feature phase (docs/modules) → build phase (docs/build-plan.md). */
export const FEATURE_PHASE_TO_BUILD_PHASE = { MVP: 1, v2: 2, v3: 3 } as const;
