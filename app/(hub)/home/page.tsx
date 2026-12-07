import type { Metadata } from "next";

import { SectionPage } from "@/components/coming-soon/section-page";
import { requireStaff } from "@/lib/auth/session";
import { formatLongDate, greeting } from "@/lib/dates";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const user = await requireStaff();
  const firstName = user.fullName.split(" ")[0];
  const now = new Date();
  return (
    <SectionPage
      id="home"
      intro={
        <div className="mb-10 flex flex-col gap-1 border-b pb-8">
          <span className="text-sm text-muted-foreground">{formatLongDate(now)}</span>
          <p className="text-xl font-semibold tracking-tight" data-testid="greeting">
            {greeting(now)}, {firstName}.
          </p>
        </div>
      }
    />
  );
}
