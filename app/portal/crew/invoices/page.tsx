import type { Metadata } from "next";

import { PortalComingSoon } from "@/components/coming-soon/portal-page";
import { CREW_PORTAL } from "@/lib/nav/sections";

export const metadata: Metadata = { title: "Invoices" };

const page = CREW_PORTAL.find((candidate) => candidate.id === "invoices")!;

export default function Page() {
  return <PortalComingSoon role="freelance" page={page} />;
}
