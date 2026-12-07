import type { Metadata } from "next";

import { PortalComingSoon } from "@/components/coming-soon/portal-page";
import { CLIENT_PORTAL } from "@/lib/nav/sections";

export const metadata: Metadata = { title: "Deliverables" };

const page = CLIENT_PORTAL.find((candidate) => candidate.id === "deliverables")!;

export default function Page() {
  return <PortalComingSoon role="client" page={page} />;
}
