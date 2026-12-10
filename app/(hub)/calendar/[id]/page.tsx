import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExternalLink, Video } from "lucide-react";

import { deleteMeeting, updateMeeting } from "@/app/(hub)/calendar/actions";
import { MeetingForm } from "@/components/calendar/meeting-form";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { getGoogleWorkspace } from "@/integrations/google";
import { formDefaults, safeBack } from "@/integrations/google/calendar-view";
import { eventIdSchema } from "@/integrations/google/event-input";

export const metadata: Metadata = { title: "Edit meeting" };

export default async function EditMeetingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string }>;
}) {
  const user = await requireStaff();
  const { id: rawId } = await params;
  const id = eventIdSchema.safeParse(decodeURIComponent(rawId));
  if (!id.success) notFound();
  const { adapter, connection } = await getGoogleWorkspace(user);
  if (!connection.canEditCalendar) redirect("/calendar");

  let event;
  try {
    event = await adapter.getEvent(id.data);
  } catch {
    redirect("/calendar");
  }
  if (!event) notFound();

  const defaults = formDefaults(event);
  const { back } = await searchParams;
  const backHref = safeBack(back, `/calendar?view=week&date=${defaults.startDate}`);
  const live = adapter.source === "live";

  return (
    <PageBody>
      <PageHeader
        title="Edit meeting"
        crumbs={[{ label: "Calendar", href: backHref }]}
        actions={
          <>
            {event.meetingLink && (
              <Button asChild size="sm">
                <a href={event.meetingLink} target="_blank" rel="noreferrer">
                  <Video /> Join
                </a>
              </Button>
            )}
            {event.url && (
              <Button asChild size="sm" variant="outline">
                <Link href={event.url} target="_blank" rel="noreferrer">
                  Open in Google Calendar <ExternalLink />
                </Link>
              </Button>
            )}
          </>
        }
      />
      <MeetingForm
        live={live}
        submitLabel="Save changes"
        backHref={backHref}
        defaults={defaults}
        action={updateMeeting.bind(null, id.data)}
        onDelete={deleteMeeting.bind(null, id.data, backHref)}
      />
    </PageBody>
  );
}
