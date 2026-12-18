import type { Role } from "@/lib/auth/roles";

/**
 * Every section of the sitemap (docs/sitemap-index.md) with its route and who
 * gets it in the left nav (docs/roles-permissions.md). Portal pages are
 * listed separately below.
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
  | "folderKanban"
  | "folderUser"
  | "calendarRange"
  | "calendarDays"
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
  | "package"
  | "checkSquare";

export type NavGroup = "Personal" | "Work" | "Library" | "Business" | "Admin";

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
  /** Left out of the sidebar (still in ⌘K); its page sits under another item. */
  inNav?: boolean;
  /** Other routes that light up this item in the sidebar. */
  alsoActive?: string[];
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
    group: "Personal",
    module: "02-home",
    summary: "Your day at a glance: priorities, meetings, shoots and everything waiting on you.",
    roles: STAFF,
  },
  {
    id: "inbox",
    title: "Inbox",
    href: "/inbox",
    icon: "inbox",
    group: "Personal",
    module: "03-inbox",
    summary: "Mail linked to clients and projects, with drafted replies for you to edit and send.",
    roles: STAFF,
  },
  {
    id: "calendar",
    title: "Calendar",
    href: "/calendar",
    icon: "calendarDays",
    group: "Personal",
    module: "02-home",
    summary: "Your calendar in one place: see the week, add, change and remove meetings, and join calls.",
    roles: STAFF,
  },
  {
    id: "approvals",
    title: "Approvals",
    href: "/approvals",
    icon: "checkSquare",
    group: "Personal",
    module: "16-admin",
    summary: "Everything an agent wants to send or change, waiting for a person to decide.",
    roles: STAFF,
  },
  {
    id: "my-projects",
    title: "My work",
    href: "/my-projects",
    icon: "folderUser",
    group: "Personal",
    module: "05-projects",
    summary: "The projects you produce, are booked on or have a task on.",
    roles: STAFF,
  },
  {
    id: "me",
    title: "My time & leave",
    href: "/me",
    icon: "calendarCheck",
    group: "Personal",
    module: "12-people-hr",
    summary: "Your own leave, timesheets and expense claims.",
    roles: STAFF,
  },
  {
    id: "projects",
    title: "Projects",
    href: "/projects",
    icon: "folderKanban",
    group: "Work",
    module: "05-projects",
    summary: "Every project from template to wrap: tasks, phases, the live deck and crew search.",
    roles: STAFF,
  },
  {
    id: "production",
    title: "Production",
    href: "/production",
    icon: "clapperboard",
    group: "Work",
    module: "06-production",
    summary: "Briefs, shot lists, shoot days, weather, backup dates and call sheets.",
    roles: STAFF,
  },
  {
    id: "post",
    title: "Post & reviews",
    href: "/post",
    icon: "film",
    group: "Work",
    module: "07-post-deliverables",
    summary: "The edit board, internal review gate and deliverables matrix.",
    roles: STAFF,
    alsoActive: ["/reviews"],
  },
  {
    id: "reviews",
    title: "Reviews",
    href: "/reviews",
    icon: "messageSquare",
    group: "Work",
    module: "08-reviews",
    summary: "Client review rounds in Frame.io, with comments turned into editor tasks.",
    roles: STAFF,
    inNav: false,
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
  },
  {
    id: "crew",
    title: "Crew & talent",
    href: "/crew",
    icon: "users",
    group: "Library",
    module: "09-crew-talent",
    summary: "The freelance crew database, availability and holds, and crew search by location.",
    roles: STAFF,
  },
  {
    id: "footage",
    title: "Footage library",
    href: "/footage",
    icon: "library",
    group: "Library",
    module: "07b-footage-library",
    summary: "Search past footage across every project, with usage rights on every clip.",
    roles: STAFF,
  },
  {
    id: "knowledge",
    title: "Knowledge & templates",
    href: "/knowledge",
    icon: "bookOpen",
    group: "Library",
    module: "13-knowledge-templates",
    summary: "SOPs, templates and the knowledge base agents use to write in Rooster's style.",
    roles: STAFF,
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
  },
  {
    id: "admin",
    title: "Settings",
    href: "/admin",
    icon: "settings",
    group: "Admin",
    module: "16-admin",
    summary: "Agents and their limits, integrations, users and access, and backups.",
    roles: LEADERSHIP_ONLY,
  },
];

export const NAV_GROUPS: readonly NavGroup[] = ["Personal", "Work", "Library", "Business", "Admin"];

export function sectionById(id: string): Section {
  const section = SECTIONS.find((candidate) => candidate.id === id);
  if (!section) throw new Error(`Unknown section ${id}`);
  return section;
}

export function sectionsForRole(role: Role): Section[] {
  return SECTIONS.filter((section) => section.roles.includes(role));
}

/** The sections a role sees in the sidebar (some pages sit under another item). */
export function navSectionsForRole(role: Role): Section[] {
  return sectionsForRole(role).filter((section) => section.inNav !== false);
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
  module: string;
};

export const CLIENT_PORTAL: readonly PortalPage[] = [
  {
    id: "overview",
    title: "My projects",
    href: "/portal/client",
    icon: "folder",
    summary: "Status, timeline and the next milestone for each of your projects.",
    module: "14-client-portal",
  },
  {
    id: "brief",
    title: "Submit a brief",
    href: "/portal/client/brief",
    icon: "send",
    summary: "Tell us what you need and we'll come back with ideas and an estimate.",
    module: "14-client-portal",
  },
  {
    id: "deck",
    title: "Project deck",
    href: "/portal/client/deck",
    icon: "presentation",
    summary: "Your version of the project deck. Comment on and approve each section.",
    module: "14-client-portal",
  },
  {
    id: "reviews",
    title: "Reviews",
    href: "/portal/client/reviews",
    icon: "messageSquare",
    summary: "Review cuts and approve estimates, treatments and finals.",
    module: "14-client-portal",
  },
  {
    id: "deliverables",
    title: "Deliverables",
    href: "/portal/client/deliverables",
    icon: "package",
    summary: "Final files for every platform, ready to download.",
    module: "14-client-portal",
  },
  {
    id: "invoices",
    title: "Invoices",
    href: "/portal/client/invoices",
    icon: "receipt",
    summary: "Your invoices and their status.",
    module: "14-client-portal",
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
  },
  {
    id: "deck",
    title: "Shoot-day deck",
    href: "/portal/crew/deck",
    icon: "presentation",
    summary: "Running order, shot list, contacts and the map for the day, on your phone.",
    module: "15-freelancer-portal",
  },
  {
    id: "availability",
    title: "Availability",
    href: "/portal/crew/availability",
    icon: "calendarCheck",
    summary: "Keep your availability up to date so producers can pencil you in.",
    module: "15-freelancer-portal",
  },
  {
    id: "invoices",
    title: "Invoices",
    href: "/portal/crew/invoices",
    icon: "receipt",
    summary: "Invoice against a booking and see when you'll be paid.",
    module: "15-freelancer-portal",
  },
  {
    id: "profile",
    title: "Profile",
    href: "/portal/crew/profile",
    icon: "idCard",
    summary: "Your kit, showreel and documents.",
    module: "15-freelancer-portal",
  },
];

