import type { Metadata } from "next";

import { SectionPage } from "@/components/coming-soon/section-page";

export const metadata: Metadata = { title: "Post & deliverables" };

export default function Page() {
  return <SectionPage id="post" />;
}
