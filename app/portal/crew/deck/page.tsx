import type { Metadata } from "next";

import { PortalComingSoon } from "@/components/coming-soon/portal-page";
import { CREW_PORTAL } from "@/lib/nav/sections";

export const metadata: Metadata = { title: "Shoot-day deck" };

const page = CREW_PORTAL.find((candidate) => candidate.id === "deck")!;

export default function Page() {
  return <PortalComingSoon role="freelance" page={page} />;
}
