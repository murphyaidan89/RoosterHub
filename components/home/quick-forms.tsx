"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { claimExpense, logTime, quickAddOptions, quickTask, requestLeave } from "@/app/actions/home";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Combobox } from "@/components/ui/combobox";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export type QuickKind = "task" | "leave" | "time" | "expense";

const TITLES: Record<QuickKind, { title: string; description: string }> = {
  task: { title: "New task", description: "Added to your list on the project." },
  leave: { title: "Request leave", description: "Goes to Leadership & Ops to approve." },
  time: { title: "Log time", description: "Hours against a project." },
  expense: { title: "Claim an expense", description: "Add a link to the receipt in Drive." },
};

const today = () => new Date().toISOString().slice(0, 10);

/** The quick-add forms, shared by the + menu and the Home quick actions. */
export function QuickDialog({ kind, onClose }: { kind: QuickKind | null; onClose: () => void }) {
  const router = useRouter();
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!kind) return;
    let live = true;
    quickAddOptions().then((data) => live && setProjects(data.projects));
    return () => {
      live = false;
    };
  }, [kind]);

  const set = (key: string) => (event: { target: { value: string } }) => setValues((prev) => ({ ...prev, [key]: event.target.value }));
  const v = (key: string, fallback = "") => values[key] ?? fallback;

  const submit = () =>
    start(async () => {
      const result =
        kind === "task"
          ? await quickTask({ title: v("title"), projectId: v("projectId"), due: v("due") || null })
          : kind === "leave"
            ? await requestLeave({ kind: v("leaveKind", "annual") as "annual", start: v("start", today()), end: v("end", today()), note: v("note") })
            : kind === "time"
              ? await logTime({ projectId: v("projectId"), date: v("date", today()), hours: Number(v("hours", "0")), note: v("note") })
              : await claimExpense({ description: v("description"), category: v("category", "travel") as "travel", euro: Number(v("euro", "0")), date: v("date", today()), projectId: v("projectId") || null, receiptUrl: v("receiptUrl") || null });
      setMessage(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
      if (result.ok) {
        setValues({});
        router.refresh();
        setTimeout(() => {
          setMessage(null);
          onClose();
        }, 900);
      }
    });

  const projectSelect = (required: boolean) => (
    <Field label={required ? "Project" : "Project (optional)"}>
      <Combobox
        aria-label="Project"
        options={projects.map((project) => ({ value: project.id, label: project.name }))}
        value={v("projectId") || null}
        onChange={(value) => setValues((prev) => ({ ...prev, projectId: value ?? "" }))}
        placeholder={required ? "Choose a project" : "Not for a project"}
      />
    </Field>
  );

  return (
    <Dialog open={kind !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {kind && (
          <div className="flex flex-col gap-4">
            <div>
              <DialogTitle>{TITLES[kind].title}</DialogTitle>
              <DialogDescription>{TITLES[kind].description}</DialogDescription>
            </div>
            {kind === "task" && (
              <>
                <Field label="Task">
                  <Input value={v("title")} onChange={set("title")} autoFocus />
                </Field>
                {projectSelect(true)}
                <Field label="Due">
                  <Input type="date" value={v("due")} onChange={set("due")} />
                </Field>
              </>
            )}
            {kind === "leave" && (
              <>
                <Field label="Kind">
                  <Select value={v("leaveKind", "annual")} onChange={set("leaveKind")}>
                    <option value="annual">Annual leave</option>
                    <option value="sick">Sick leave</option>
                    <option value="training">Training</option>
                    <option value="other">Other</option>
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="From">
                    <Input type="date" value={v("start", today())} onChange={set("start")} />
                  </Field>
                  <Field label="To">
                    <Input type="date" value={v("end", today())} onChange={set("end")} />
                  </Field>
                </div>
                <Field label="Note">
                  <Textarea rows={2} value={v("note")} onChange={set("note")} />
                </Field>
              </>
            )}
            {kind === "time" && (
              <>
                {projectSelect(true)}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Date">
                    <Input type="date" value={v("date", today())} onChange={set("date")} />
                  </Field>
                  <Field label="Hours">
                    <Input type="number" step="0.25" min="0" value={v("hours")} onChange={set("hours")} />
                  </Field>
                </div>
                <Field label="Note">
                  <Input value={v("note")} onChange={set("note")} />
                </Field>
              </>
            )}
            {kind === "expense" && (
              <>
                <Field label="What for">
                  <Input value={v("description")} onChange={set("description")} autoFocus />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Amount (€)">
                    <Input type="number" step="0.01" min="0" value={v("euro")} onChange={set("euro")} />
                  </Field>
                  <Field label="Date">
                    <Input type="date" value={v("date", today())} onChange={set("date")} />
                  </Field>
                </div>
                <Field label="Category">
                  <Select value={v("category", "travel")} onChange={set("category")}>
                    <option value="travel">Travel</option>
                    <option value="meals">Meals</option>
                    <option value="kit">Kit</option>
                    <option value="parking">Parking</option>
                    <option value="other">Other</option>
                  </Select>
                </Field>
                {projectSelect(false)}
                <Field label="Receipt link">
                  <Input value={v("receiptUrl")} onChange={set("receiptUrl")} placeholder="https://drive.google.com/…" />
                </Field>
              </>
            )}
            {message && <p className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}>{message.text}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={pending}>
                {pending && <Loader2 className="size-4 animate-spin" />} Save
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
