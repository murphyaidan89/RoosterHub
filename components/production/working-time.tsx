import { Scale } from "lucide-react";

import { Panel } from "@/components/dashboard/parts";
import { TonePill } from "@/components/data/pill";
import { GUIDANCE_LABEL, type DayCheck, type Severity } from "@/lib/working-time";

const TONE: Record<Severity, "bad" | "warn" | "muted"> = { law: "bad", agreement: "warn", info: "muted" };
const LABEL: Record<Severity, string> = { law: "Working time law", agreement: "Crew agreement", info: "Note" };
const HOW = { address: "from the location's address", coordinates: "from the location's map position", default: "couldn't tell from the location, so Irish rules are used" };

/** The working time check for one shoot day: what's wrong, how to fix it, and the rules behind it. */
export function WorkingTimePanel({ check }: { check: DayCheck }) {
  const { jurisdiction: rules, findings, detected, hours } = check;
  const law = rules.statutory;
  const deal = rules.crewAgreement;
  return (
    <Panel
      title="Working time"
      testId="working-time"
      description={
        <span>
          {rules.name} ({HOW[detected.how]}). {GUIDANCE_LABEL}
        </span>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        {hours && (
          <p className="text-muted-foreground">
            {hours.span.toFixed(1)} hours call to wrap, about {hours.worked.toFixed(1)} hours worked after breaks.
          </p>
        )}
        {findings.length === 0 ? (
          <p className="flex items-center gap-2">
            <TonePill tone="good">Looks fine</TonePill> Breaks, day length, turnaround and weekly rest are within the rules.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {findings.map((row) => (
              <li key={row.id} className="flex flex-col gap-1 rounded-md border p-3">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  <TonePill tone={TONE[row.severity]}>{LABEL[row.severity]}</TonePill>
                  {row.title}
                </span>
                <span className="text-muted-foreground">{row.detail}</span>
                {row.fix && (
                  <span>
                    <strong>Suggested fix:</strong> {row.fix}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <details className="rounded-md border bg-muted/30 p-3">
          <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Scale className="size-3.5" /> The rules for {rules.name} (checked {rules.checkedOn})
          </summary>
          <div className="mt-2 flex flex-col gap-2 text-sm">
            <p>
              <strong>Law:</strong> {rules.law}.
            </p>
            <ul className="list-disc pl-5">
              {law.breaks.map((row) => (
                <li key={row.afterHours}>{row.note}</li>
              ))}
              <li>At least {law.dailyRestHours} hours&apos; rest between working days.</li>
              <li>Weekly rest: {law.weeklyRest.text}</li>
              <li>{law.averageWeek.text}</li>
              <li>
                Under-18s: no more than {law.young.maxDayHours} hours a day or {law.young.maxWeekHours} a week, {law.young.breakMinutes} minutes&apos; break after {law.young.breakAfterHours} hours,{" "}
                {law.young.dailyRestHours} hours&apos; rest between days, {law.young.weeklyRestText.charAt(0).toLowerCase() + law.young.weeklyRestText.slice(1)} {law.young.nightText}
              </li>
            </ul>
            <p className="text-muted-foreground">{law.productionExemption}</p>
            {deal && (
              <>
                <p>
                  <strong>Crew agreement (guidance):</strong> {deal.name}. {deal.appliesTo}
                </p>
                <ul className="list-disc pl-5">
                  <li>{deal.standardDayText}</li>
                  {deal.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </>
            )}
            <p className="text-muted-foreground">{rules.freelancerNote}</p>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {[...rules.sources, ...(deal ? [deal.source] : [])].map((source) => (
                <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="underline">
                  {source.label}
                </a>
              ))}
            </p>
          </div>
        </details>
      </div>
    </Panel>
  );
}
