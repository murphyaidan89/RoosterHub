import { Bot, Plug, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { FeaturePhase, Milestone, ModuleFeature } from "@/lib/modules/parse";
import { FEATURE_PHASES, countByPhase } from "@/lib/modules/parse";
import { PHASE_LABELS, type Delivery } from "@/lib/nav/sections";
import { cn } from "@/lib/utils";

/** One colour per build phase, so the eye can tell "soon" from "later" at a glance. */
const PHASE_BADGE = { 0: "highlight", 1: "info", 2: "agent", 3: "outline" } as const;

const PHASE_BAR = { 0: "bg-highlight", 1: "bg-info", 2: "bg-agent", 3: "bg-muted-foreground" } as const;

const PHASE_HEADINGS: Record<FeaturePhase, { title: string; blurb: string }> = {
  MVP: { title: "MVP", blurb: "The first real version the team works in day to day." },
  v2: { title: "v2 · Scale", blurb: "Once the MVP is live: automation, portals in full and creative assist." },
  v3: { title: "v3 · AI studio", blurb: "Performance loops, QC and publishing." },
};

const LATER_NOTES: Record<1 | 2 | 3, string> = {
  1: "Not part of the interview demo. It's built in Phase 1, when the team moves into the hub day to day.",
  2: "Not part of the interview demo. It's built in Phase 2, once the MVP is live.",
  3: "Planned for Phase 3, the AI studio.",
};

function isAgent(name: string) {
  return /agent|assistant/i.test(name);
}

export type ComingSoonProps = {
  eyebrow: string;
  title: string;
  summary: string;
  delivery: Delivery;
  milestones: Milestone[];
  features: ModuleFeature[];
  /**
   * "staff" shows the build plan, milestones and who each feature is for.
   * "portal" keeps it friendly for clients and freelancers: no internal plan.
   */
  audience?: "staff" | "portal";
  source: string;
  intro?: React.ReactNode;
};

export function ComingSoon({
  eyebrow,
  title,
  summary,
  delivery,
  milestones,
  features,
  audience = "staff",
  source,
  intro,
}: ComingSoonProps) {
  const counts = countByPhase(features);
  const showAudience = audience === "staff";
  const deliveringMilestones = delivery.milestones
    .map((code) => milestones.find((milestone) => milestone.code === code))
    .filter((milestone): milestone is Milestone => Boolean(milestone));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-12" data-testid="coming-soon">
      {intro}
      <div className="flex flex-col gap-3">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{eyebrow}</span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{summary}</p>
      </div>

      {audience === "portal" ? (
        <section
          aria-label="When this arrives"
          className="relative mt-8 overflow-hidden rounded-xl border bg-card p-5 sm:p-6"
        >
          <div className="absolute inset-y-0 left-0 w-1 bg-highlight" aria-hidden />
          <Badge variant="highlight" data-testid="coming-in">
            Coming soon
          </Badge>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            We&apos;re building this now. It will appear here as soon as it&apos;s ready, and your producer will let you
            know.
          </p>
        </section>
      ) : (
        <section
          aria-label="When this arrives"
          className="relative mt-8 overflow-hidden rounded-xl border bg-card p-5 sm:p-6"
        >
          <div className={`absolute inset-y-0 left-0 w-1 ${PHASE_BAR[delivery.phase]}`} aria-hidden />
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={PHASE_BADGE[delivery.phase]} data-testid="coming-in">
              Coming in {PHASE_LABELS[delivery.phase]}
            </Badge>
            {deliveringMilestones.map((milestone) => (
              <Badge key={milestone.code} variant="outline">
                {milestone.code} · {milestone.title}
              </Badge>
            ))}
          </div>
          {delivery.phase === 0 ? (
            <ul className="mt-4 flex flex-col gap-3">
              {deliveringMilestones.map((milestone) => (
                <li key={milestone.code} className="text-sm leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">{milestone.code}.</span> {milestone.description}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{LATER_NOTES[delivery.phase]}</p>
          )}
          {delivery.note && <p className="mt-3 text-sm text-muted-foreground">{delivery.note}</p>}
        </section>
      )}

      <div className="mt-10 flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <h2 className="text-sm font-semibold">{showAudience ? "Planned features" : "What's coming"}</h2>
        {showAudience && (
          <dl className="flex gap-5 text-sm text-muted-foreground">
            <div className="flex gap-1.5">
              <dt>Total</dt>
              <dd className="font-medium tabular-nums text-foreground" data-testid="feature-count">
                {features.length}
              </dd>
            </div>
            {FEATURE_PHASES.map((phase) => (
              <div key={phase} className="flex gap-1.5">
                <dt>{phase}</dt>
                <dd className="font-medium tabular-nums text-foreground">{counts[phase]}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-8">
        {FEATURE_PHASES.filter((phase) => counts[phase] > 0).map((phase) => {
          const inPhase = features.filter((feature) => feature.phase === phase);
          const pages = [...new Set(inPhase.map((feature) => feature.page))];
          return (
            <section key={phase} aria-label={PHASE_HEADINGS[phase].title}>
              {showAudience && (
                <div className="flex items-baseline gap-3 border-b pb-2">
                  <h3 className="text-[13px] font-semibold">
                    {PHASE_HEADINGS[phase].title}
                  </h3>
                  <p className="text-xs text-muted-foreground">{PHASE_HEADINGS[phase].blurb}</p>
                </div>
              )}
              <div className="flex flex-col">
                {pages.map((page) => (
                  <div
                    key={page}
                    className={cn(
                      "grid gap-x-6 border-b border-dashed py-3 last:border-0",
                      showAudience && "sm:grid-cols-[10rem_1fr]",
                    )}
                  >
                    {showAudience && (
                      <div className="pb-1 pt-0.5 text-xs font-medium text-muted-foreground sm:pb-0">{page}</div>
                    )}
                    <ul className="flex flex-col gap-3">
                      {inPhase
                        .filter((feature) => feature.page === page)
                        .map((feature) => (
                          <li key={feature.feature} className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium">{feature.feature}</span>
                              {feature.integrations.map((integration) => (
                                <span
                                  key={integration}
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]",
                                    isAgent(integration) ? "bg-agent-soft text-agent" : "bg-info-soft text-info",
                                  )}
                                >
                                  {isAgent(integration) ? (
                                    <Bot className="size-3" aria-hidden />
                                  ) : (
                                    <Plug className="size-3" aria-hidden />
                                  )}
                                  {integration}
                                </span>
                              ))}
                            </div>
                            {feature.description && (
                              <p className="max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
                                {feature.description}
                              </p>
                            )}
                            {showAudience && (
                              <p className="text-[11px] text-muted-foreground/80">For: {feature.audience}</p>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
        {features.length === 0 && (
          <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
            Nothing planned here for your role yet.
          </p>
        )}
      </div>

      {showAudience && (
        <p className="mt-12 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Sparkles className="size-3" aria-hidden />
          Generated from <code className="font-mono">{source}</code>
        </p>
      )}
    </div>
  );
}
