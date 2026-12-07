import type { Metadata } from "next";

import { PortalComingSoon } from "@/components/coming-soon/portal-page";
import { PortalWelcome } from "@/components/shell/portal-welcome";
import { CLIENT_PORTAL } from "@/lib/nav/sections";

export const metadata: Metadata = { title: "My projects" };

const page = CLIENT_PORTAL.find((candidate) => candidate.id === "overview")!;

export default function Page() {
  return <PortalComingSoon role="client" page={page} intro={<PortalWelcome />} />;
}
