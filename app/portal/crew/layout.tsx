import { PortalShell } from "@/components/shell/portal-shell";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { CREW_PORTAL } from "@/lib/nav/sections";

export default async function CrewPortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("freelance");
  return (
    <PortalShell
      viewer={{ id: user.id, role: user.role, fullName: user.fullName, title: user.title, company: user.company }}
      demoMode={env.demoMode}
      portalName="Crew portal"
      pages={CREW_PORTAL}
    >
      {children}
    </PortalShell>
  );
}
