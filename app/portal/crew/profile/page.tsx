import type { Metadata } from "next";

import { PortalComingSoon } from "@/components/coming-soon/portal-page";
import { CREW_PORTAL } from "@/lib/nav/sections";

export const metadata: Metadata = { title: "Profile" };

const page = CREW_PORTAL.find((candidate) => candidate.id === "profile")!;

export default function Page() {
  return <PortalComingSoon role="freelance" page={page} />;
}
