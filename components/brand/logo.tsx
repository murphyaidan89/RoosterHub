import { cn } from "@/lib/utils";

/** Rooster mark: a rounded tile with three comb points. Simple and original. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M9 21.5V15c0-1.1.9-2 2-2h.4c.8 0 1.5-.5 1.8-1.2l.6-1.4c.3-.8 1.5-.8 1.8 0l.5 1.2c.2.5.9.5 1.1 0l.5-1.2c.3-.8 1.5-.8 1.8 0l.6 1.4c.3.7 1 1.2 1.8 1.2h.1c1.1 0 2 .9 2 2v6.5"
        className="fill-none stroke-comb"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ className, suffix = "Hub" }: { className?: string; suffix?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">
        Rooster <span className="font-normal text-muted-foreground">{suffix}</span>
      </span>
    </span>
  );
}
