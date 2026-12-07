import { PortalShell } from "@/components/shell/portal-shell";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { CLIENT_PORTAL } from "@/lib/nav/sections";

export default async function ClientPortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("client");
  return (
    <PortalShell
      viewer={{ id: user.id, role: user.role, fullName: user.fullName, title: user.title, company: user.company }}
      demoMode={env.demoMode}
      portalName="Client portal"
      pages={CLIENT_PORTAL}
    >
      {children}
    </PortalShell>
  );
}
