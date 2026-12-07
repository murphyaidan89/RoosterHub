import { cn } from "@/lib/utils";

/**
 * Maverick Social's monogram, from mavericksocial.com/favicon.svg. Ink tile
 * with a cream M in light mode; it inverts in dark mode so it stays visible
 * on the near-black sidebar.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-7 shrink-0", className)}>
      <rect width="64" height="64" rx="12" className="fill-primary" />
      <path
        d="M14 46V18h7.2L32 35.4 42.8 18H50v28h-6.6V29.6L34.2 44h-4.4l-9.2-14.4V46z"
        className="fill-primary-foreground"
      />
    </svg>
  );
}

/** "Rooster Hub" (or a portal name) next to the Maverick monogram. */
export function Wordmark({
  className,
  name = "Rooster",
  suffix = "Hub",
}: {
  className?: string;
  name?: string;
  suffix?: string;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">
        {name} <span className="font-normal text-muted-foreground">{suffix}</span>
      </span>
    </span>
  );
}

/**
 * Typographic version of the Maverick Social logo (bold MAVERICK over light
 * SOCIAL), drawn in Figtree. Used large on the sign-in page.
 */
export function MaverickLogo({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Maverick Social"
      className={cn("inline-flex flex-col uppercase tracking-[0.01em] [&>span]:leading-[0.95]", className)}
    >
      <span className="font-extrabold">Maverick</span>
      <span className="font-light">Social</span>
    </span>
  );
}
