import type { Role } from "@/lib/auth/roles";
import type {
  AgentBudget,
  AgentRun,
  Client,
  ClientFeedback,
  Crew,
  CrewBooking,
  Deliverable,
  FreelancerInvoice,
  Invoice,
  IsoDate,
  Lead,
  Project,
  ProjectFinancials,
  ShootDay,
  StaffCapacity,
  Task,
} from "./types";

/** Who is asking. In M1 this is the Supabase session; RLS reads the same two facts. */
export type Viewer = { id: string; role: Role };

/**
 * The one door the dashboards use to read data. Every method is scoped to
 * the viewer, the way row-level security will scope the same queries in M1:
 * a role that may not see a table gets an empty list, never an error, and
 * never a filtered-in-the-UI copy of someone else's rows.
 *
 * Today the only implementation is the sample source (./sample-source.ts).
 * M1 adds a Supabase source with the same methods, and `getDataSource()`
 * picks it when Supabase is configured. The dashboards don't change.
 */
export interface HubDataSource {
  /** Today's date in Europe/Dublin, YYYY-MM-DD. */
  today(): IsoDate;
  clients(viewer: Viewer): Promise<Client[]>;
  projects(viewer: Viewer): Promise<Project[]>;
  /** Leadership & Ops only. */
  projectFinancials(viewer: Viewer): Promise<ProjectFinancials[]>;
  /** Staff only. */
  tasks(viewer: Viewer): Promise<Task[]>;
  shootDays(viewer: Viewer): Promise<ShootDay[]>;
  /** Staff see all crew; a freelancer sees only their own crew record. */
  crew(viewer: Viewer): Promise<Crew[]>;
  crewBookings(viewer: Viewer): Promise<CrewBooking[]>;
  deliverables(viewer: Viewer): Promise<Deliverable[]>;
  /** Leadership: all. Client: their own company's, never drafts. Others: none. */
  invoices(viewer: Viewer): Promise<Invoice[]>;
  /** Leadership: all. Freelancer: their own. Others: none. */
  freelancerInvoices(viewer: Viewer): Promise<FreelancerInvoice[]>;
  /** Leadership & Ops only. */
  clientFeedback(viewer: Viewer): Promise<ClientFeedback[]>;
  /** Leadership & Ops only. */
  leads(viewer: Viewer): Promise<Lead[]>;
  /** Leadership & Ops only. */
  staffCapacity(viewer: Viewer): Promise<StaffCapacity[]>;
  /** Leadership & Ops only. */
  agentRuns(viewer: Viewer): Promise<AgentRun[]>;
  /** Leadership & Ops only. */
  agentBudgets(viewer: Viewer): Promise<AgentBudget[]>;
}
