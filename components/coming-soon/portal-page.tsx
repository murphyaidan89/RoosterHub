import { requireRole } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";
import { loadMilestones, loadModule } from "@/lib/modules/load";
import type { PortalPage as PortalPageConfig } from "@/lib/nav/sections";
import { ComingSoon } from "./coming-soon";

/** A portal page that isn't built yet, scoped to the portal's own features. */
export async function PortalComingSoon({
  role,
  page,
  intro,
}: {
  role: Extract<Role, "client" | "freelance">;
  page: PortalPageConfig;
  intro?: React.ReactNode;
}) {
  await requireRole(role);
  const doc = loadModule(page.module);
  const features = doc.features.filter(
    (feature) => page.features.includes(feature.feature) && feature.roles.includes(role),
  );
  return (
    <ComingSoon
      eyebrow={doc.title}
      title={page.title}
      summary={page.summary}
      delivery={page.delivery}
      milestones={loadMilestones()}
      features={features}
      audience="portal"
      source={`docs/modules/${page.module}.md`}
      intro={intro}
    />
  );
}
