"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Trash2 } from "lucide-react";

import type { MeetingFormState } from "@/app/(hub)/calendar/actions";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export type MeetingDefaults = {
  title: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  allDay: boolean;
  location: string;
  description: string;
  attendees: string;
  hasMeet: boolean;
};

/** Add or change a meeting. Google emails guests only if "Email guests" is ticked. */
export function MeetingForm({
  defaults,
  action,
  onDelete,
  live,
  backHref,
  submitLabel,
}: {
  defaults: MeetingDefaults;
  action: (state: MeetingFormState, form: FormData) => Promise<MeetingFormState>;
  onDelete?: (notifyGuests: boolean) => Promise<MeetingFormState>;
  live: boolean;
  backHref: string;
  submitLabel: string;
}) {
  const [state, formAction, saving] = useActionState(action, {});
  const [allDay, setAllDay] = useState(defaults.allDay);
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();
  const [notify, setNotify] = useState(true);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <form action={formAction} className="flex flex-col gap-4" data-testid="meeting-form">
        <input type="hidden" name="back" value={backHref} />
        <Field label="Title" htmlFor="title">
          <Input id="title" name="title" defaultValue={defaults.title} required maxLength={300} autoFocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="startDate">
            <div className="flex gap-2">
              <Input
                id="startDate"
                name="startDate"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                }}
                required
              />
              {!allDay && <Input aria-label="Start time" name="startTime" type="time" defaultValue={defaults.startTime} required className="w-36 shrink-0" />}
            </div>
          </Field>
          <Field label="Ends" htmlFor="endDate">
            <div className="flex gap-2">
              <Input id="endDate" name="endDate" type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
              {!allDay && <Input aria-label="End time" name="endTime" type="time" defaultValue={defaults.endTime} required className="w-36 shrink-0" />}
            </div>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> All day
        </label>
        <Field label="Guests" htmlFor="attendees" hint="Email addresses, separated by commas.">
          <Textarea id="attendees" name="attendees" defaultValue={defaults.attendees} className="min-h-16" placeholder="name@example.com, other@example.com" />
        </Field>
        <Field label="Location" htmlFor="location">
          <Input id="location" name="location" defaultValue={defaults.location} maxLength={500} />
        </Field>
        <Field label="Notes" htmlFor="description">
          <Textarea id="description" name="description" defaultValue={defaults.description} />
        </Field>
        <div className="flex flex-col gap-2">
          {!defaults.hasMeet && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox name="addMeet" defaultChecked={!defaults.title} /> Add a Google Meet video call
            </label>
          )}
          {defaults.hasMeet && <input type="hidden" name="addMeet" value="on" />}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox name="notifyGuests" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Email guests about this
            {live ? "" : " (Google not connected: nothing is sent)"}
          </label>
        </div>
        {state.error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm" role="alert">
            {state.error}
          </p>
        )}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} {submitLabel}
          </Button>
          <Button asChild variant="ghost">
            <Link href={backHref}>Cancel</Link>
          </Button>
        </div>
      </form>

      {onDelete && (
        <div className="flex flex-col gap-2 border-t pt-4">
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">
                Remove this meeting from {live ? "your Google Calendar" : "the placeholder calendar"}
                {notify ? " and email the guests" : ""}?
              </span>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleting}
                data-testid="confirm-remove"
                onClick={() =>
                  startDelete(async () => {
                    const result = await onDelete(notify);
                    if (result?.error) setDeleteError(result.error);
                  })
                }
              >
                {deleting && <Loader2 className="animate-spin" />} Yes, remove it
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                Keep it
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" className="w-fit" onClick={() => setConfirming(true)}>
              <Trash2 /> Remove meeting
            </Button>
          )}
          {deleteError && (
            <p className="text-sm text-destructive" role="alert">
              {deleteError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
