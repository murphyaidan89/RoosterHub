import Link from "next/link";
import { Check, Circle } from "lucide-react";

import { journeyGaps, type JourneyStep } from "@/lib/projects/journey";
import { cn } from "@/lib/utils";

/** Lead → Brief → … → Wrap, with the checks for where the project is now and anything missed on the way. */
export function JourneyStrip({ steps }: { steps: JourneyStep[] }) {
  const current = steps.find((step) => step.state === "current");
  const gaps = journeyGaps(steps).filter((gap) => gap.step !== current?.label);
  return (
    <section aria-label="Project journey" data-testid="journey-strip" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <ol className="flex items-start gap-1 overflow-x-auto pb-1">
        {steps.map((step, index) => {
          const missing = step.state !== "upcoming" && step.checks.some((check) => !check.done);
          return (
            <li key={step.id} className="flex min-w-[5.5rem] flex-1 flex-col items-center gap-1.5 text-center" aria-current={step.state === "current" ? "step" : undefined}>
              <div className="flex w-full items-center">
                <span className={cn("h-px flex-1", index === 0 ? "bg-transparent" : step.state === "upcoming" ? "bg-border" : "bg-success")} />
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px]",
                    step.state === "done" && !missing && "border-success bg-success text-background",
                    step.state === "done" && missing && "border-warning bg-warning/20 text-warning",
                    step.state === "current" && "border-highlight bg-highlight/15 text-highlight ring-2 ring-highlight/30",
                    step.state === "upcoming" && "text-muted-foreground",
                  )}
                >
                  {step.state === "done" ? missing ? "!" : <Check className="size-3.5" /> : step.state === "current" ? <Circle className="size-2.5 fill-current" /> : index + 1}
                </span>
                <span className={cn("h-px flex-1", index === steps.length - 1 ? "bg-transparent" : steps[index + 1]?.state === "upcoming" ? "bg-border" : "bg-success")} />
              </div>
              <span className={cn("text-xs", step.state === "current" ? "font-semibold text-foreground" : "text-muted-foreground")}>{step.label}</span>
            </li>
          );
        })}
      </ol>
      {current && current.checks.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Now · {current.label}</span>
          {current.checks.map((check) => (
            <CheckItem key={check.label} done={check.done} label={check.label} href={check.href} />
          ))}
        </div>
      )}
      {gaps.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm" data-testid="journey-gaps">
          <span className="text-xs font-medium uppercase tracking-wide text-warning">Missed earlier</span>
          {gaps.map((gap) => (
            <CheckItem key={`${gap.step}-${gap.check.label}`} done={false} label={`${gap.step}: ${gap.check.label}`} href={gap.check.href} />
          ))}
        </div>
      )}
    </section>
  );
}

function CheckItem({ done, label, href }: { done: boolean; label: string; href?: string }) {
  const body = (
    <span className={cn("inline-flex items-center gap-1.5", done ? "text-muted-foreground" : "text-foreground")}>
      {done ? <Check className="size-3.5 text-success" /> : <Circle className="size-3 text-warning" />}
      {label}
    </span>
  );
  return href && !done ? (
    <Link href={href} className="hover:underline">
      {body}
    </Link>
  ) : (
    body
  );
}
