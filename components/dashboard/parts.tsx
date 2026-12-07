import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CheckCircle2, CircleDashed, Clock, CloudRain, CloudSun, Sun, XCircle } from "lucide-react";

import { Card } from "@/components/ui/card";
import { formatLongDate, greeting } from "@/lib/dates";
import { formatMoney, formatMoneyWhole } from "@/lib/money";
import type { Money } from "@/lib/data/types";
import { cn } from "@/lib/utils";

/** Greeting band at the top of every dashboard. */
export function DashboardHeader({
  firstName,
  subtitle,
  children,
}: {
  firstName: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const now = new Date();
  return (
    <header className="mb-8 flex flex-col gap-4 border-b pb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted-foreground">{formatLongDate(now)}</span>
        <p className="text-2xl font-semibold tracking-tight" data-testid="greeting">
          {greeting(now)}, {firstName}.
        </p>
        {subtitle && <div className="text-sm text-muted-foreground">{subtitle}</div>}
      </div>
      {children}
    </header>
  );
}

export function DashboardGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("grid grid-cols-1 gap-4 lg:grid-cols-6 [&>*]:min-w-0", className)} {...props} />;
}

export function money(value: Money): string {
  return formatMoneyWhole(value.amountCents, value.currency);
}

/** With cents, for small sums such as AI spend. */
export function moneyExact(value: Money): string {
  return formatMoney(value.amountCents, value.currency);
}

export function moneyList(values: Money[]): string {
  return values.length ? values.map(money).join(" + ") : formatMoneyWhole(0);
}

type Tone = "default" | "good" | "warn" | "bad";

const TONE_TEXT: Record<Tone, string> = {
  default: "text-muted-foreground",
  good: "text-success",
  warn: "text-[color-mix(in_oklch,var(--warning)_75%,var(--foreground))]",
  bad: "text-destructive",
};

/** A single headline number. */
export function StatTile({
  label,
  value,
  hint,
  tone = "default",
  testId,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  testId?: string;
}) {
  return (
    <Card className="flex flex-col gap-2 p-5" data-testid={testId}>
      <span className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</span>
      <span className="text-3xl font-semibold tracking-tight tabular-nums">{value}</span>
      {hint && <span className={cn("text-sm", TONE_TEXT[tone])}>{hint}</span>}
    </Card>
  );
}

export function StatRow({ children, columns = 4 }: { children: React.ReactNode; columns?: 4 | 5 }) {
  return (
    <div className={cn("mb-4 grid grid-cols-2 gap-4", columns === 5 ? "md:grid-cols-3 xl:grid-cols-5" : "lg:grid-cols-4")}>
      {children}
    </div>
  );
}

/** A titled card holding one part of a dashboard. */
export function Panel({
  title,
  description,
  href,
  hrefLabel = "Open",
  className,
  children,
  testId,
}: {
  title: string;
  description?: React.ReactNode;
  href?: string;
  hrefLabel?: string;
  className?: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <Card className={cn("flex min-w-0 flex-col", className)} data-testid={testId}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {href && (
          <Link
            href={href}
            className="inline-flex shrink-0 items-center gap-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {hrefLabel}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
      <div className="flex-1 px-5 pb-5 pt-4">{children}</div>
    </Card>
  );
}

/** Horizontal bars for one measure across categories. Single series, so one colour and no legend. */
export function BarList({
  rows,
  format = (value) => String(value),
  emptyLabel = "Nothing here yet.",
}: {
  rows: { key: string; label: string; value: number; detail?: string }[];
  format?: (value: number) => string;
  emptyLabel?: string;
}) {
  const max = Math.max(0, ...rows.map((row) => row.value));
  if (!rows.length) return <Empty>{emptyLabel}</Empty>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key} className="group grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-muted-foreground">{row.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-muted" title={`${row.label}: ${format(row.value)}`}>
            <span
              className="block h-full rounded-full bg-brand transition-opacity group-hover:opacity-80"
              style={{ width: max ? `${Math.max(row.value ? 3 : 0, (row.value / max) * 100)}%` : 0 }}
            />
          </span>
          <span className="min-w-8 text-right font-medium tabular-nums">
            {format(row.value)}
            {row.detail && <span className="ml-2 font-normal text-muted-foreground">{row.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars by month. One series; the tooltip carries the detail. */
export function MonthBars({
  months,
}: {
  months: { key: string; label: string; value: number; display: string; tooltip: string }[];
}) {
  const max = Math.max(1, ...months.map((month) => month.value));
  return (
    <div className="flex h-40 items-end gap-3" role="img" aria-label="Invoiced by month">
      {months.map((month) => (
        <div key={month.key} className="group flex h-full flex-1 flex-col items-center justify-end gap-2" title={month.tooltip}>
          <span className="text-[11px] tabular-nums text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
            {month.display}
          </span>
          <span
            className="w-full max-w-10 rounded-t-[4px] bg-brand transition-opacity group-hover:opacity-80"
            style={{ height: `${Math.max(month.value ? 2 : 0, (month.value / max) * 100)}%` }}
          />
          <span className="text-xs text-muted-foreground">{month.label}</span>
        </div>
      ))}
    </div>
  );
}

/** A thin progress meter; over 100% turns to warning or alert. */
export function Meter({ pct, warnAt = 90, badAt = 100, label }: { pct: number; warnAt?: number; badAt?: number; label: string }) {
  const tone = pct > badAt ? "bg-destructive" : pct >= warnAt ? "bg-warning" : "bg-brand";
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-muted" role="meter" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span className={cn("block h-full rounded-full", tone)} style={{ width: `${Math.min(100, pct)}%` }} />
    </span>
  );
}

export type PillTone = "neutral" | "good" | "warn" | "bad" | "muted";

const PILL_STYLES: Record<PillTone, string> = {
  neutral: "border-transparent bg-secondary text-secondary-foreground",
  good: "border-transparent bg-success/12 text-success",
  warn: "border-transparent bg-warning/15 text-[color-mix(in_oklch,var(--warning)_70%,var(--foreground))]",
  bad: "border-transparent bg-destructive/12 text-destructive",
  muted: "text-muted-foreground",
};

const PILL_ICONS: Record<PillTone, React.ComponentType<{ className?: string }> | null> = {
  neutral: Clock,
  good: CheckCircle2,
  warn: AlertTriangle,
  bad: XCircle,
  muted: CircleDashed,
};

/** Status with an icon and a word, never colour alone. */
export function Pill({ tone, children, className }: { tone: PillTone; children: React.ReactNode; className?: string }) {
  const Icon = PILL_ICONS[tone];
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4",
        PILL_STYLES[tone],
        className,
      )}
    >
      {Icon && <Icon className="size-3" aria-hidden />}
      {children}
    </span>
  );
}

export function WeatherPill({ risk }: { risk: "clear" | "watch" | "poor" }) {
  const config = {
    clear: { icon: Sun, label: "Fair forecast", className: "text-muted-foreground" },
    watch: { icon: CloudSun, label: "Keep an eye", className: "text-[color-mix(in_oklch,var(--warning)_75%,var(--foreground))]" },
    poor: { icon: CloudRain, label: "Poor forecast", className: "text-destructive" },
  }[risk];
  const Icon = config.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", config.className)}>
      <Icon className="size-3.5" aria-hidden />
      {config.label}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

/** A simple list row: main text, secondary line and something on the right. */
export function ListRow({
  title,
  meta,
  aside,
  testId,
}: {
  title: React.ReactNode;
  meta?: React.ReactNode;
  aside?: React.ReactNode;
  testId?: string;
}) {
  return (
    <li className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0" data-testid={testId}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{title}</span>
        {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
      </div>
      {aside && <div className="flex shrink-0 flex-col items-end gap-1 text-right text-sm">{aside}</div>}
    </li>
  );
}

export function List({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y">{children}</ul>;
}

/** Shown on every dashboard until M1: the numbers are made up. */
export function SampleDataNote() {
  return (
    <p className="mt-10 text-center text-xs text-muted-foreground" data-testid="sample-data-note">
      Sample data: every client, project and figure here is fictional until the database is connected.
    </p>
  );
}
