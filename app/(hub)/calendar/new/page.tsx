import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { createMeeting } from "@/app/(hub)/calendar/actions";
import { MeetingForm } from "@/components/calendar/meeting-form";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { requireStaff } from "@/lib/auth/session";
import { getGoogleWorkspace } from "@/integrations/google";
import { dublinDay, safeBack } from "@/integrations/google/calendar-view";

export const metadata: Metadata = { title: "New meeting" };

export default async function NewMeetingPage({ searchParams }: { searchParams: Promise<{ date?: string; back?: string }> }) {
  const user = await requireStaff();
  const { adapter, connection } = await getGoogleWorkspace(user);
  if (!connection.canEditCalendar) redirect("/calendar");
  const { date, back } = await searchParams;
  const day = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : dublinDay(new Date());
  const live = adapter.source === "live";
  const backHref = safeBack(back, `/calendar?view=week&date=${day}`);
  return (
    <PageBody>
      <PageHeader
        title="New meeting"
        crumbs={[{ label: "Calendar", href: backHref }]}
        description={live ? `Adds it to ${connection.accountEmail ?? "your Google Calendar"}.` : "Adds it to the placeholder calendar until Google is connected."}
      />
      <MeetingForm
        live={live}
        submitLabel="Add meeting"
        backHref={backHref}
        action={createMeeting}
        defaults={{
          title: "",
          startDate: day,
          startTime: "10:00",
          endDate: day,
          endTime: "10:30",
          allDay: false,
          location: "",
          description: "",
          attendees: "",
          hasMeet: false,
        }}
      />
    </PageBody>
  );
}
