import type { Metadata } from "next";

import { SectionPage } from "@/components/coming-soon/section-page";

export const metadata: Metadata = { title: "Inbox" };

export default function Page() {
  return <SectionPage id="inbox" />;
}
