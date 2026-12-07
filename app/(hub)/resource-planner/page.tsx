import type { Metadata } from "next";

import { SectionPage } from "@/components/coming-soon/section-page";

export const metadata: Metadata = { title: "Resource planner" };

export default function Page() {
  return <SectionPage id="resource-planner" />;
}
