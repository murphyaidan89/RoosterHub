"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Crosshair } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { DAY_WIDTH, dayOffset, dragSpan, packLanes, shiftDate, ticks, visibleRange, type DragMode, type GanttScale, type Span } from "@/lib/gantt";
import type { Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { TONE_BAR, TONE_BLOCK } from "./pill";

/**
 * The hub's one timeline (Gantt) chart. Every timeline view uses it: the
 * shared table's Timeline view (projects, tasks, shoot days, deliverables,
 * reviews, leave) and the resource planner's people-and-kit timeline.
 *
 * Bars can be dragged to move them, or stretched from either end, when the
 * item allows it; arrow keys do the same a day at a time (Shift stretches the
 * end). Colour only repeats what the bar's status already says in words.
 */

export type GanttItem = Span & {
  id: string;
  label: string;
  /** Shown under the label in the left column, e.g. the project. */
  sub?: string;
  tone: Tone;
  /** Group (section) this item sits in. */
  group?: string;
  /** A single date shown as a diamond, e.g. a deadline. */
  milestone?: boolean;
  /** Whether the bar can be moved, and whether its ends can be stretched. */
  movable?: boolean;
  resizable?: boolean;
  /** Where a click goes when the chart has no onOpen. */
  href?: string;
  /** Extra words for the hover text, e.g. "Pencil hold". */
  detail?: string;
};

export type GanttGroup = { key: string; label: string; sub?: string; href?: string; tone?: Tone; section?: string };

type Props = {
  items: GanttItem[];
  /** Group order and labels. Items without a group sit at the top. */
  groups?: GanttGroup[];
  /**
   * rows: one row per item, groups as collapsible headers with a summary bar.
   * lanes: one block per group with its items packed into as few lines as fit
   * (who is busy when, like a resource planner).
   */
  layout?: "rows" | "lanes";
  onOpen?: (id: string) => void;
  onChange?: (id: string, span: Span) => void;
  /** Header of the left column. */
  heading?: string;
  /** How many records have no dates (so aren't on the chart). */
  undated?: number;
  defaultScale?: GanttScale;
  today?: string;
};

const ROW = 36;
const LABEL_W = 256;
/** Bars at least this wide show their name inside. */
const LABEL_INSIDE = 90;
const SCALES: { key: GanttScale; label: string }[] = [
  { key: "day", label: "Days" },
  { key: "week", label: "Weeks" },
  { key: "month", label: "Months" },
];

function todayIso() {
  const now = new Date();
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(now);
}

const rangeText = (span: Span) => (span.start === span.end ? formatDate(span.start) : `${formatDate(span.start)} – ${formatDate(span.end)}`);

export function Gantt({ items, groups, layout = "rows", onOpen, onChange, heading = "", undated = 0, defaultScale, today: todayProp }: Props) {
  const today = todayProp ?? todayIso();
  const spanDays = useMemo(() => {
    if (!items.length) return 0;
    const first = items.reduce((min, item) => (item.start < min ? item.start : min), items[0].start);
    const last = items.reduce((max, item) => (item.end > max ? item.end : max), items[0].end);
    return dayOffset(first, last);
  }, [items]);
  const [scale, setScale] = useState<GanttScale>(defaultScale ?? (spanDays > 150 ? "month" : spanDays > 35 ? "week" : "day"));
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  // While dragging: the bar, how, where the pointer started, and how far it has gone in days.
  const [drag, setDrag] = useState<{ id: string; mode: DragMode; x: number; days: number; moved: boolean } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const dayW = DAY_WIDTH[scale];
  const range = useMemo(() => visibleRange(items, today, scale), [items, today, scale]);
  const head = useMemo(() => ticks(range.from, range.days, scale), [range, scale]);
  const width = range.days * dayW;
  const todayX = dayOffset(range.from, today) * dayW;

  const scrollToToday = (smooth = true) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: Math.max(0, todayX - dayW * 7), behavior: smooth ? "smooth" : "auto" });
  };
  // Open on this week, whatever the zoom.
  useEffect(() => scrollToToday(false), [scale]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = (item: GanttItem): Span => (drag && drag.id === item.id ? dragSpan(item, drag.mode, drag.days) : item);

  /** Lines to draw: group headers and bars, in order. */
  type Line = { kind: "group"; group: GanttGroup; span: Span | null; count: number; section?: string } | { kind: "item"; item: GanttItem; lane?: number } | { kind: "section"; label: string };
  const lines = useMemo(() => {
    const out: Line[] = [];
    const byGroup = new Map<string, GanttItem[]>();
    for (const item of items) byGroup.set(item.group ?? "", [...(byGroup.get(item.group ?? "") ?? []), item]);
    const order: GanttGroup[] = [
      ...(groups ?? []),
      ...[...byGroup.keys()].filter((key) => key && !(groups ?? []).some((group) => group.key === key)).map((key) => ({ key, label: key })),
    ];
    const loose = byGroup.get("") ?? [];
    for (const item of loose) out.push({ kind: "item", item });
    let section: string | undefined;
    for (const group of order) {
      const members = byGroup.get(group.key) ?? [];
      if (!members.length && layout === "rows") continue;
      if (group.section && group.section !== section) {
        section = group.section;
        out.push({ kind: "section", label: section });
      }
      const span = members.length
        ? { start: members.reduce((m, i) => (i.start < m ? i.start : m), members[0].start), end: members.reduce((m, i) => (i.end > m ? i.end : m), members[0].end) }
        : null;
      out.push({ kind: "group", group, span, count: members.length });
      if (layout === "lanes") {
        // A short bar's name sits beside it, so keep the next bar in that lane clear of it.
        const lanes = packLanes(
          members.map((item) => {
            const barW = (dayOffset(item.start, item.end) + 1) * dayW;
            const extra = barW >= LABEL_INSIDE ? 0 : Math.ceil((item.label.length * 6.5 + 12) / dayW);
            return { start: item.start, end: shiftDate(item.end, extra) };
          }),
        );
        members.forEach((item, index) => out.push({ kind: "item", item, lane: lanes[index] }));
      } else if (!collapsed.has(group.key)) {
        for (const item of members) out.push({ kind: "item", item });
      }
    }
    return out;
  }, [items, groups, layout, collapsed, dayW]);

  const openItem = (item: GanttItem) => {
    if (onOpen) onOpen(item.id);
    else if (item.href) window.location.assign(item.href);
  };

  const finish = (item: GanttItem) => {
    if (!drag) return;
    const next = dragSpan(item, drag.mode, drag.days);
    setDrag(null);
    if (!drag.moved) {
      openItem(item);
      return;
    }
    if (onChange && (next.start !== item.start || next.end !== item.end)) onChange(item.id, next);
  };

  const keyMove = (item: GanttItem, event: React.KeyboardEvent) => {
    if (!onChange || !item.movable) return;
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const mode: DragMode = event.shiftKey && item.resizable ? "end" : "move";
    onChange(item.id, dragSpan(item, mode, step));
  };

  if (!items.length) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="gantt-view">
        Nothing has dates yet{undated ? `: ${undated} without a date` : ""}.
      </p>
    );
  }

  const dragged = drag?.moved ? items.find((item) => item.id === drag.id) : undefined;

  const bar = (item: GanttItem, top = 0, height = ROW) => {
    const span = shown(item);
    const left = dayOffset(range.from, span.start) * dayW;
    const barW = Math.max(dayW, (dayOffset(span.start, span.end) + 1) * dayW);
    const dragging = drag?.id === item.id;
    const canMove = Boolean(onChange && item.movable);
    const canStretch = canMove && item.resizable && !item.milestone;
    const title = `${item.label}${item.sub ? ` · ${item.sub}` : ""}\n${rangeText(span)}${item.detail ? `\n${item.detail}` : ""}${canMove ? "\nDrag to move" + (canStretch ? ", or drag an end to change dates" : "") : ""}`;
    const down = (mode: DragMode) => (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      setDrag({ id: item.id, mode: canMove ? mode : "move", x: event.clientX, days: 0, moved: false });
    };
    const moveTo = (event: React.PointerEvent) => {
      if (!drag || drag.id !== item.id) return;
      const dx = event.clientX - drag.x;
      const days = canMove ? Math.round(dx / dayW) : 0;
      const moved = drag.moved || Math.abs(dx) > 4;
      if (days !== drag.days || moved !== drag.moved) setDrag({ ...drag, days, moved });
    };
    const handlers = {
      // Enter or Space on a focused bar (a click with no pointer) opens it.
      onClick: (event: React.MouseEvent) => {
        if (event.detail === 0) openItem(item);
      },
      onPointerMove: moveTo,
      onPointerUp: () => finish(item),
      onPointerCancel: () => setDrag(null),
    };
    const inside = barW >= LABEL_INSIDE && !item.milestone;
    if (item.milestone) {
      const size = Math.min(16, height - 14);
      return (
        <div key={item.id} className="absolute" style={{ left: left + dayW / 2 - size / 2, top: top + (height - size) / 2 }}>
          <button
            type="button"
            title={title}
            aria-label={`${item.label}, ${rangeText(span)}`}
            onPointerDown={down("move")}
            onKeyDown={(event) => keyMove(item, event)}
            {...handlers}
            className={cn("block rotate-45 rounded-[3px] ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", TONE_BAR[item.tone], canMove ? "cursor-grab touch-none" : "cursor-pointer", dragging && "cursor-grabbing ring-2 ring-ring")}
            style={{ width: size, height: size }}
            data-testid="gantt-bar"
          />
          <span className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap text-xs text-muted-foreground">{layout === "lanes" ? item.label : formatDate(span.start).slice(0, 5)}</span>
        </div>
      );
    }
    return (
      <div key={item.id} className="absolute" style={{ left, width: barW, top: top + 6, height: height - 12 }}>
        <button
          type="button"
          title={title}
          aria-label={`${item.label}, ${rangeText(span)}`}
          onPointerDown={down("move")}
          onKeyDown={(event) => keyMove(item, event)}
          {...handlers}
          className={cn(
            "flex size-full items-center overflow-hidden rounded-md px-2 text-left text-[11px] font-medium shadow-xs ring-offset-background transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            TONE_BLOCK[item.tone],
            canMove ? "cursor-grab touch-none" : "cursor-pointer",
            dragging && drag?.moved && "cursor-grabbing ring-2 ring-ring",
          )}
          data-testid="gantt-bar"
        >
          {inside && <span className="truncate">{item.label}</span>}
        </button>
        {canStretch && (
          <>
            <span onPointerDown={down("start")} {...handlers} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize touch-none rounded-l-md hover:bg-foreground/20" aria-hidden />
            <span onPointerDown={down("end")} {...handlers} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize touch-none rounded-r-md hover:bg-foreground/20" aria-hidden />
          </>
        )}
        {!inside && <span className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap text-xs text-muted-foreground">{item.label}</span>}
        {dragging && drag?.moved && (
          <span className="pointer-events-none absolute -top-6 left-0 z-20 whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background">{rangeText(span)}</span>
        )}
      </div>
    );
  };

  // Lanes layout: each group is one block, as tall as its lanes.
  const laneCount = (key: string) => Math.max(1, ...lines.filter((line): line is Extract<Line, { kind: "item" }> => line.kind === "item" && line.item.group === key).map((line) => (line.lane ?? 0) + 1));

  const grid = (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {scale === "day" &&
        head.minor.map((tick) => (
          <div key={tick.offset} className={cn("absolute inset-y-0 border-r border-border/40", tick.weekend && "bg-muted/50")} style={{ left: tick.offset * dayW, width: dayW }} />
        ))}
      {scale === "week" && head.minor.map((tick) => <div key={tick.offset} className="absolute inset-y-0 border-r border-border/50" style={{ left: tick.offset * dayW, width: tick.days * dayW }} />)}
      {scale === "month" && head.months.map((tick) => <div key={tick.offset} className="absolute inset-y-0 border-r border-border/50" style={{ left: tick.offset * dayW, width: tick.days * dayW }} />)}
      {todayX >= 0 && todayX <= width && <div className="absolute inset-y-0 w-0.5 bg-highlight" style={{ left: todayX + dayW / 2 - 1 }} />}
    </div>
  );

  return (
    <div className="flex flex-col gap-2" data-testid="gantt-view">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex rounded-md border bg-card p-0.5" role="group" aria-label="Zoom">
          {SCALES.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={scale === option.key}
              onClick={() => setScale(option.key)}
              className={cn("h-7 rounded px-2.5 font-medium text-muted-foreground hover:text-foreground", scale === option.key && "bg-secondary text-foreground")}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => scrollToToday()}>
          <Crosshair className="size-3.5" /> Today
        </Button>
        <span className="text-muted-foreground" aria-live="polite">
          {dragged ? <span className="font-medium text-foreground">{dragged.label}: {rangeText(shown(dragged))}</span> : onChange ? "Drag a bar to move it, or an end to change its dates." : "Click a bar to open it."}
          {undated > 0 && ` ${undated} without dates ${undated === 1 ? "isn't" : "aren't"} shown.`}
        </span>
      </div>

      <div ref={scroller} className="max-h-[70vh] overflow-auto rounded-lg border bg-card">
        <div className="relative" style={{ width: LABEL_W + width }}>
          {/* Header: months, then days or weeks */}
          <div className="sticky top-0 z-20 flex border-b bg-card text-[11px] text-muted-foreground">
            <div className="sticky left-0 z-30 flex shrink-0 items-end border-r bg-card px-3 pb-1.5 font-medium" style={{ width: LABEL_W }}>
              {heading}
            </div>
            <div className="relative" style={{ width, height: scale === "month" ? 28 : 48 }}>
              {head.months.map((tick) => (
                <div key={tick.offset} className="absolute top-0 h-6 truncate border-r px-2 pt-1 font-medium text-foreground" style={{ left: tick.offset * dayW, width: tick.days * dayW }}>
                  {tick.days * dayW > 50 ? tick.label : ""}
                </div>
              ))}
              {head.minor.map((tick) => (
                <div
                  key={tick.offset}
                  className={cn("absolute bottom-0 h-6 truncate border-r border-t px-1 pt-1 tabular-nums", tick.weekend && "bg-muted/50", scale === "day" && "text-center")}
                  style={{ left: tick.offset * dayW, width: tick.days * dayW }}
                >
                  {tick.label}
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="absolute inset-y-0" style={{ left: LABEL_W, width }}>
              {grid}
            </div>
            {lines.map((line, index) => {
              if (line.kind === "section") {
                return (
                  <div key={`s-${line.label}-${index}`} className="relative flex border-b bg-muted/60">
                    <div className="sticky left-0 z-10 shrink-0 bg-muted px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" style={{ width: LABEL_W }}>
                      {line.label}
                    </div>
                  </div>
                );
              }
              if (line.kind === "group") {
                const { group, span, count } = line;
                if (layout === "lanes") {
                  const lanes = laneCount(group.key);
                  const members = lines.filter((l): l is Extract<Line, { kind: "item" }> => l.kind === "item" && l.item.group === group.key);
                  return (
                    <div key={`g-${group.key}`} className="relative flex border-b hover:bg-accent/30" style={{ height: Math.max(44, lanes * ROW) }}>
                      <div className="sticky left-0 z-10 flex shrink-0 flex-col justify-center border-r bg-card px-3" style={{ width: LABEL_W }}>
                        {group.href ? (
                          <Link href={group.href} className="truncate text-sm font-medium hover:underline">
                            {group.label}
                          </Link>
                        ) : (
                          <span className="truncate text-sm font-medium">{group.label}</span>
                        )}
                        {group.sub && <span className="truncate text-xs text-muted-foreground">{group.sub}</span>}
                      </div>
                      <div className="relative" style={{ width }}>
                        {members.map((member) => bar(member.item, (member.lane ?? 0) * ROW))}
                      </div>
                    </div>
                  );
                }
                const shut = collapsed.has(group.key);
                const left = span ? dayOffset(range.from, span.start) * dayW : 0;
                const w = span ? (dayOffset(span.start, span.end) + 1) * dayW : 0;
                return (
                  <div key={`g-${group.key}`} className="relative flex border-b bg-muted/30">
                    <button
                      type="button"
                      onClick={() => setCollapsed((current) => {
                        const next = new Set(current);
                        if (next.has(group.key)) next.delete(group.key);
                        else next.add(group.key);
                        return next;
                      })}
                      aria-expanded={!shut}
                      className="sticky left-0 z-10 flex shrink-0 items-center gap-1.5 border-r bg-muted px-2 py-2 text-left text-sm font-semibold"
                      style={{ width: LABEL_W }}
                    >
                      {shut ? <ChevronRight className="size-4 shrink-0" aria-hidden /> : <ChevronDown className="size-4 shrink-0" aria-hidden />}
                      <span className="truncate">{group.label}</span>
                      <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">{count}</span>
                    </button>
                    <div className="relative" style={{ width }}>
                      {span && (
                        <div
                          className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-foreground/25"
                          style={{ left, width: w }}
                          title={`${group.label}: ${rangeText(span)}`}
                        />
                      )}
                    </div>
                  </div>
                );
              }
              if (layout === "lanes") return null;
              const { item } = line;
              return (
                <div key={item.id} className="relative flex border-b last:border-b-0 hover:bg-accent/30" style={{ height: ROW }}>
                  <div className="sticky left-0 z-10 flex shrink-0 flex-col justify-center border-r bg-card px-3" style={{ width: LABEL_W }}>
                    {onOpen ? (
                      <button type="button" onClick={() => openItem(item)} className="truncate text-left text-sm font-medium hover:underline">
                        {item.label}
                      </button>
                    ) : item.href ? (
                      <Link href={item.href} className="truncate text-sm font-medium hover:underline">
                        {item.label}
                      </Link>
                    ) : (
                      <span className="truncate text-sm font-medium">{item.label}</span>
                    )}
                    {item.sub && <span className="truncate text-[11px] leading-tight text-muted-foreground">{item.sub}</span>}
                  </div>
                  <div className="relative" style={{ width }}>
                    {bar(item)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
