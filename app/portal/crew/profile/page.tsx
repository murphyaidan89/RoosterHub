import type { Metadata } from "next";

import { Empty, Panel } from "@/components/dashboard/parts";
import { StatusPill } from "@/components/data/pill";
import { ProfileForm } from "@/components/portal/crew-forms";
import { PortalPage } from "@/components/portal/portal-page";
import { Prose } from "@/components/ui/prose";
import { anyHub } from "@/lib/hub";
import { crewContext } from "@/lib/portal";

export const metadata: Metadata = { title: "Profile" };

export default async function Page() {
  const hub = await anyHub();
  const { me } = await crewContext(hub);
  const docs = await hub.load("knowledgeDocs");
  if (!me) return <PortalPage title="Profile"><Empty>Your profile isn&apos;t linked yet. Ask the producer who booked you.</Empty></PortalPage>;
  return (
    <PortalPage title="Profile" description="Keep your details, kit and showreel up to date. Producers see this when they're crewing up.">
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <ProfileForm
          crewId={me.id}
          initial={{
            phone: me.phone ?? "",
            email: me.email ?? "",
            baseTown: me.baseTown,
            travelRadiusMiles: String(me.travelRadiusMiles),
            roles: me.roles.join(", "),
            kit: me.kit.join(", "),
            showreelUrl: me.showreelUrl ?? "",
          }}
        />
        <div className="flex flex-col gap-4">
          <Panel title="Documents">
            <div className="flex flex-col gap-2 text-sm">
              <span className="flex items-center gap-2">
                Insurance, tax and drone paperwork <StatusPill set="docsStatus" value={me.docsStatus} />
              </span>
              <span className="text-xs text-muted-foreground">Email updated documents to crew@ and we&apos;ll mark them here.</span>
            </div>
          </Panel>
          {docs.length > 0 && (
            <Panel title="Crew guides">
              <div className="flex flex-col gap-4">
                {docs.map((doc) => (
                  <details key={doc.id} className="text-sm">
                    <summary className="cursor-pointer font-medium">{doc.title}</summary>
                    <Prose text={doc.body} className="mt-2" />
                  </details>
                ))}
              </div>
            </Panel>
          )}
        </div>
      </div>
    </PortalPage>
  );
}
