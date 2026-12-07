import { AppShell } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/session";
import { env } from "@/lib/env";

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <AppShell
      viewer={{ id: user.id, role: user.role, fullName: user.fullName, title: user.title, company: user.company }}
      demoMode={env.demoMode}
    >
      {children}
    </AppShell>
  );
}
