"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireStaff } from "@/lib/auth/session";
import { getGoogleWorkspace } from "@/integrations/google";
import { backTo } from "@/integrations/google/calendar-view";
import { eventIdSchema, parseEventForm } from "@/integrations/google/event-input";

export type MeetingFormState = { error?: string };

const CANT_EDIT =
  "Your Google connection can only read the calendar. Press Reconnect Google on the Calendar page, then try again.";

function friendly(error: unknown): string {
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status: unknown }).status) : 0;
  if (status === 403) return CANT_EDIT;
  if (status === 404 || status === 410) return "That meeting isn't in the calendar any more.";
  return "Google didn't accept the change. Please try again in a minute.";
}

async function editableCalendar() {
  const user = await requireStaff();
  const { adapter, connection } = await getGoogleWorkspace(user);
  return { adapter, connection };
}

export async function createMeeting(_prev: MeetingFormState, form: FormData): Promise<MeetingFormState> {
  const parsed = parseEventForm(form);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const { adapter, connection } = await editableCalendar();
  if (!connection.canEditCalendar) return { error: CANT_EDIT };
  try {
    await adapter.createEvent(parsed.data);
  } catch (error) {
    return { error: friendly(error) };
  }
  revalidatePath("/calendar");
  revalidatePath("/home");
  redirect(backTo(form.get("back"), parsed.data.startDate, "saved"));
}

export async function updateMeeting(id: string, _prev: MeetingFormState, form: FormData): Promise<MeetingFormState> {
  const eventId = eventIdSchema.safeParse(id);
  if (!eventId.success) return { error: "That meeting couldn't be found." };
  const parsed = parseEventForm(form);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const { adapter, connection } = await editableCalendar();
  if (!connection.canEditCalendar) return { error: CANT_EDIT };
  try {
    await adapter.updateEvent(eventId.data, parsed.data);
  } catch (error) {
    return { error: friendly(error) };
  }
  revalidatePath("/calendar");
  revalidatePath("/home");
  redirect(backTo(form.get("back"), parsed.data.startDate, "saved"));
}

export async function deleteMeeting(id: string, back: string, notifyGuests: boolean): Promise<MeetingFormState> {
  const eventId = eventIdSchema.safeParse(id);
  if (!eventId.success) return { error: "That meeting couldn't be found." };
  const { adapter, connection } = await editableCalendar();
  if (!connection.canEditCalendar) return { error: CANT_EDIT };
  try {
    await adapter.deleteEvent(eventId.data, notifyGuests === true);
  } catch (error) {
    return { error: friendly(error) };
  }
  revalidatePath("/calendar");
  revalidatePath("/home");
  redirect(backTo(back, null, "removed"));
}
