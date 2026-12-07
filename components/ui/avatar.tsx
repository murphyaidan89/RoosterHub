import * as React from "react";

import { cn } from "@/lib/utils";

/** Initials avatar. No photos are stored in the hub (link, don't store). */
function Avatar({ name, className, ...props }: React.ComponentProps<"span"> & { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      data-slot="avatar"
      aria-hidden
      className={cn(
        "inline-flex size-7 shrink-0 select-none items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground ring-1 ring-border",
        className,
      )}
      {...props}
    >
      {initials}
    </span>
  );
}

export { Avatar };
