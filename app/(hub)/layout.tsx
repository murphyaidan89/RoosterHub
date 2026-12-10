import { CustomOptionsSync } from "@/components/data/custom-options-sync";
import { AppShell } from "@/components/shell/app-shell";
import { env } from "@/lib/env";
import { staffHub } from "@/lib/hub";

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const hub = await staffHub();
  const { user } = hub;
  const options = await hub.load("customOptions");
  return (
    <AppShell
      viewer={{ id: user.id, role: user.role, fullName: user.fullName, title: user.title, company: user.company }}
      demoMode={env.demoMode}
    >
      <CustomOptionsSync rows={options.map(({ optionSet, value, label, tone, position }) => ({ optionSet, value, label, tone, position }))} />
      {children}
    </AppShell>
  );
}
