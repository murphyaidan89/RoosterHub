import type { Metadata } from "next";

import { PortalComingSoon } from "@/components/coming-soon/portal-page";
import { PortalWelcome } from "@/components/shell/portal-welcome";
import { CREW_PORTAL } from "@/lib/nav/sections";

export const metadata: Metadata = { title: "My jobs" };

const page = CREW_PORTAL.find((candidate) => candidate.id === "jobs")!;

export default function Page() {
  return <PortalComingSoon role="freelance" page={page} intro={<PortalWelcome />} />;
}
