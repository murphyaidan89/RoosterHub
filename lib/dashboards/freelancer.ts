import type { HubDataSource, Viewer } from "@/lib/data";
import type { CrewBooking, FreelancerInvoice, IsoDate, Money, ShootDay } from "@/lib/data/types";
import { eurTotal, plusDays, sumMoney } from "./shared";

/**
 * Crew portal home. Only the freelancer's own bookings, call sheets and
 * invoices. The only money shown is the freelancer's own invoices: no day
 * rates, budgets or other crew.
 */
export type FreelancerDashboard = {
  today: IsoDate;
  kpis: {
    upcoming: number;
    confirmed: number;
    pencilled: number;
    awaitingPayment: Money[];
    paid12m: Money;
  };
  bookings: {
    id: string;
    date: IsoDate;
    backupDate: IsoDate | null;
    projectName: string;
    location: string;
    callTime: string;
    role: string;
    status: Exclude<CrewBooking["status"], "released">;
    holdExpires: IsoDate | null;
    callSheetReady: boolean;
    weatherRisk: ShootDay["weatherRisk"];
  }[];
  holdsToAnswer: number;
  invoices: (Pick<FreelancerInvoice, "id" | "reference" | "amount" | "submitted" | "status" | "paidOn"> & {
    projectName: string;
  })[];
};

export async function getFreelancerDashboard(source: HubDataSource, viewer: Viewer): Promise<FreelancerDashboard> {
  const today = source.today();
  const [projects, shootDays, bookings, invoices] = await Promise.all([
    source.projects(viewer),
    source.shootDays(viewer),
    source.crewBookings(viewer),
    source.freelancerInvoices(viewer),
  ]);

  const projectName = new Map(projects.map((project) => [project.id, project.name]));
  const shootById = new Map(shootDays.map((shoot) => [shoot.id, shoot]));
  // The hold on a backup date travels with its main booking.
  const upcoming = bookings
    .filter((booking) => !booking.backup)
    .filter((booking) => booking.status !== "released")
    .map((booking) => ({ booking, shoot: shootById.get(booking.shootDayId) }))
    .filter((entry): entry is { booking: CrewBooking; shoot: ShootDay } => Boolean(entry.shoot && entry.shoot.date >= today))
    .sort((a, b) => a.shoot.date.localeCompare(b.shoot.date))
    .map(({ booking, shoot }) => ({
      id: booking.id,
      date: shoot.date,
      backupDate: shoot.backupDate,
      projectName: projectName.get(shoot.projectId) ?? "",
      location: shoot.location,
      callTime: shoot.callTime,
      role: booking.role,
      status: booking.status as Exclude<CrewBooking["status"], "released">,
      holdExpires: booking.holdExpires,
      callSheetReady: shoot.callSheet === "sent" && booking.status === "confirmed",
      weatherRisk: shoot.weatherRisk,
    }));

  const yearAgo = plusDays(today, -365);
  return {
    today,
    kpis: {
      upcoming: upcoming.length,
      confirmed: upcoming.filter((booking) => booking.status === "confirmed").length,
      pencilled: upcoming.filter((booking) => booking.status === "pencil").length,
      awaitingPayment: sumMoney(invoices.filter((invoice) => invoice.status !== "paid").map((invoice) => invoice.amount)),
      paid12m: eurTotal(
        invoices.filter((invoice) => invoice.status === "paid" && (invoice.paidOn ?? "") >= yearAgo).map((i) => i.amount),
      ),
    },
    bookings: upcoming,
    holdsToAnswer: upcoming.filter((booking) => booking.status === "pencil").length,
    invoices: [...invoices]
      .sort((a, b) => b.submitted.localeCompare(a.submitted))
      .map((invoice) => ({
        id: invoice.id,
        reference: invoice.reference,
        amount: invoice.amount,
        submitted: invoice.submitted,
        status: invoice.status,
        paidOn: invoice.paidOn,
        projectName: projectName.get(invoice.projectId) ?? "",
      })),
  };
}
