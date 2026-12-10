import { Lock } from "lucide-react";

import { ROLE_LABELS } from "@/lib/auth/roles";
import type { Hub } from "@/lib/hub";
import { canSeeSection, sectionById } from "@/lib/nav/sections";

export function NoAccess({ title, roleLabel }: { title: string; roleLabel: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center" data-testid="no-access">
      <span className="flex size-10 items-center justify-center rounded-full bg-secondary">
        <Lock className="size-4 text-muted-foreground" aria-hidden />
      </span>
      <h1 className="text-lg font-semibold">{title} isn&apos;t available to you</h1>
      <p className="text-sm text-muted-foreground">
        The {roleLabel} role doesn&apos;t include this section. If you think you need it, ask someone in Leadership &amp; Ops.
      </p>
    </div>
  );
}

/** Server-side section check: returns the no-access page, or null when allowed. */
export function guardSection(hub: Hub, id: string): React.ReactElement | null {
  if (canSeeSection(hub.user.role, id)) return null;
  return <NoAccess title={sectionById(id).title} roleLabel={ROLE_LABELS[hub.user.role]} />;
}
