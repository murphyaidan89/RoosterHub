import { Lock } from "lucide-react";

import { requireStaff } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { featuresForRole } from "@/lib/modules/parse";
import { loadMilestones, loadModule } from "@/lib/modules/load";
import { canSeeSection, sectionById } from "@/lib/nav/sections";
import { ComingSoon } from "./coming-soon";

/**
 * A hub section that isn't built yet. Checks the role on the server, then
 * renders the section's planned features straight from docs/modules.
 */
export async function SectionPage({ id, intro }: { id: string; intro?: React.ReactNode }) {
  const user = await requireStaff();
  const section = sectionById(id);

  if (!canSeeSection(user.role, id)) {
    return <NoAccess title={section.title} roleLabel={ROLE_LABELS[user.role]} />;
  }

  const doc = loadModule(section.module);
  return (
    <ComingSoon
      eyebrow={`${doc.number} · ${doc.title}`}
      title={section.title}
      summary={section.summary}
      delivery={section.delivery}
      milestones={loadMilestones()}
      features={featuresForRole(doc, user.role)}
      source={`docs/modules/${section.module}.md`}
      intro={intro}
    />
  );
}

export function NoAccess({ title, roleLabel }: { title: string; roleLabel: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center" data-testid="no-access">
      <span className="flex size-10 items-center justify-center rounded-full bg-secondary">
        <Lock className="size-4 text-muted-foreground" aria-hidden />
      </span>
      <h1 className="text-lg font-semibold">{title} isn&apos;t available to you</h1>
      <p className="text-sm text-muted-foreground">
        The {roleLabel} role doesn&apos;t include this section. If you think you need it, ask someone in Leadership &amp;
        Ops.
      </p>
    </div>
  );
}
