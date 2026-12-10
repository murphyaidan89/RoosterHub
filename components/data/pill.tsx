import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Info, Sparkles, XCircle } from "lucide-react";

import { optionLabel, optionTone, type OptionSet, type Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";

const STYLES: Record<Tone, string> = {
  neutral: "border-transparent bg-secondary text-secondary-foreground",
  good: "border-transparent bg-success-soft text-success",
  warn: "border-transparent bg-warning/15 text-[color-mix(in_oklch,var(--warning)_70%,var(--foreground))]",
  bad: "border-transparent bg-destructive/12 text-destructive",
  muted: "text-muted-foreground",
  info: "border-transparent bg-info-soft text-info",
  accent: "border-transparent bg-highlight-soft text-highlight",
};

const ICONS: Record<Tone, React.ComponentType<{ className?: string }> | null> = {
  neutral: Clock,
  good: CheckCircle2,
  warn: AlertTriangle,
  bad: XCircle,
  muted: CircleDashed,
  info: Info,
  accent: Sparkles,
};

/** A status: icon plus word, never colour alone. */
export function TonePill({ tone, children, className, icon = true }: { tone: Tone; children: React.ReactNode; className?: string; icon?: boolean }) {
  const Icon = ICONS[tone];
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4",
        STYLES[tone],
        className,
      )}
    >
      {icon && Icon && <Icon className="size-3" aria-hidden />}
      {children}
    </span>
  );
}

export function StatusPill({ set, value, className }: { set: OptionSet; value: string | null | undefined; className?: string }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <TonePill tone={optionTone(set, value)} className={className}>
      {optionLabel(set, value)}
    </TonePill>
  );
}

export const TONE_BAR: Record<Tone, string> = {
  neutral: "bg-muted-foreground/40",
  good: "bg-success",
  warn: "bg-warning",
  bad: "bg-destructive",
  muted: "bg-muted-foreground/25",
  info: "bg-info",
  accent: "bg-highlight",
};

/** Monday-style full-colour cells (status, priority…): label text on solid colour. */
export const TONE_BLOCK: Record<Tone, string> = {
  neutral: "bg-secondary text-secondary-foreground",
  good: "bg-success text-background",
  warn: "bg-warning text-background",
  bad: "bg-destructive text-background",
  muted: "bg-muted-foreground/35 text-foreground",
  info: "bg-info text-background",
  accent: "bg-highlight text-background",
};

/** Group colours: the title text and the bar down the left of its rows. */
export const TONE_GROUP: Record<Tone, { text: string; border: string }> = {
  neutral: { text: "text-foreground", border: "border-l-muted-foreground/50" },
  good: { text: "text-success", border: "border-l-success" },
  warn: { text: "text-warning", border: "border-l-warning" },
  bad: { text: "text-destructive", border: "border-l-destructive" },
  muted: { text: "text-muted-foreground", border: "border-l-muted-foreground/40" },
  info: { text: "text-info", border: "border-l-info" },
  accent: { text: "text-highlight", border: "border-l-highlight" },
};
