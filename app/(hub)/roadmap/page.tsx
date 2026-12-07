import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, CircleDashed } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { requireStaff } from "@/lib/auth/session";
import { countByPhase, featuresForRole } from "@/lib/modules/parse";
import { loadMilestones, loadModules } from "@/lib/modules/load";
import { CLIENT_PORTAL, CREW_PORTAL, PHASE_LABELS, SECTIONS } from "@/lib/nav/sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Build roadmap" };

function badgeFor(arrives: string | undefined) {
  if (arrives?.startsWith("Phase 0")) return "highlight" as const;
  if (arrives?.startsWith("Phase 1")) return "info" as const;
  if (arrives?.startsWith("Phase 2")) return "agent" as const;
  return "outline" as const;
}

export default async function RoadmapPage() {
  const user = await requireStaff();
  const milestones = loadMilestones();
  const modules = loadModules();
  const done = milestones.filter((milestone) => milestone.done).length;

  const sectionByModule = new Map(SECTIONS.map((section) => [section.module, section]));
  const portalHome: Record<string, { href: string; phase: string }> = {
    "14-client-portal": { href: CLIENT_PORTAL[0].href, phase: "Phase 0 · M6, M9, M10" },
    "15-freelancer-portal": { href: CREW_PORTAL[0].href, phase: "Phase 0 · M6, M8, M10" },
    "00-global-every-page": { href: "/home", phase: "Phase 0 · M0, M2, M11" },
    "01-login-access": { href: "/login", phase: "Phase 0 · M0" },
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-col gap-3">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Build roadmap</span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">How Rooster Hub gets built</h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          Phase 0 is the interview demo: the whole 12-step loop on sample data with no API keys. Each milestone is
          reviewed in a preview before the next one starts.
        </p>
      </div>

      <section className="mt-10" aria-labelledby="milestones">
        <div className="flex items-baseline justify-between border-b pb-2">
          <h2 id="milestones" className="text-sm font-semibold">
            Phase 0 milestones
          </h2>
          <span className="text-xs tabular-nums text-muted-foreground" data-testid="milestones-done">
            {done} of {milestones.length} done
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
          <div className="h-full rounded-full bg-highlight" style={{ width: `${(done / milestones.length) * 100}%` }} />
        </div>
        <ol className="mt-4 grid gap-x-8 sm:grid-cols-2">
          {milestones.map((milestone) => (
            <li key={milestone.code} className="flex gap-3 border-b border-dashed py-3">
              {milestone.done ? (
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Done" />
              ) : (
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not started" />
              )}
              <div className="min-w-0">
                <div className="text-sm font-medium">
                  <span className="tabular-nums text-muted-foreground">{milestone.code}</span> {milestone.title}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {milestone.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12" aria-labelledby="modules">
        <h2 id="modules" className="border-b pb-2 text-sm font-semibold">
          Every section of the sitemap
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Section</th>
                <th className="py-2 pr-4 font-medium">Arrives</th>
                <th className="py-2 pr-4 text-right font-medium">MVP</th>
                <th className="py-2 pr-4 text-right font-medium">v2</th>
                <th className="py-2 text-right font-medium">v3</th>
              </tr>
            </thead>
            <tbody>
              {[...modules.values()].map((doc) => {
                const section = sectionByModule.get(doc.id);
                const portal = portalHome[doc.id];
                const visible = section ? section.roles.includes(user.role) : true;
                const href = section?.href ?? portal?.href;
                const arrives = section
                  ? section.delivery.phase === 0
                    ? `Phase 0 · ${section.delivery.milestones.join(", ")}`
                    : PHASE_LABELS[section.delivery.phase]
                  : portal?.phase;
                const counts = countByPhase(featuresForRole(doc, "leadership"));
                const linkable = visible && href && !href.startsWith("/portal") && href !== "/login";
                return (
                  <tr key={doc.id} className="border-t">
                    <td className="py-2.5 pr-4">
                      <span className="mr-2 tabular-nums text-muted-foreground">{doc.number}</span>
                      {linkable ? (
                        <Link href={href} className="font-medium hover:underline">
                          {doc.title}
                        </Link>
                      ) : (
                        <span className="font-medium">{doc.title}</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={badgeFor(arrives)}>{arrives}</Badge>
                    </td>
                    <td className={cn("py-2.5 pr-4 text-right tabular-nums")}>{counts.MVP}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{counts.v2}</td>
                    <td className="py-2.5 text-right tabular-nums">{counts.v3}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
