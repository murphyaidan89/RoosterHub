"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Plus, Trash2 } from "lucide-react";

import { addBudgetLine, removeBudgetLine, saveBudgetLine, setBudgetMarkups, startBudget, type BudgetLinePatch } from "@/app/actions/budget";
import { StatRow, StatTile } from "@/components/dashboard/parts";
import { Button } from "@/components/ui/button";
import { lineEstimateCents, sectionOf, sheetTotals } from "@/lib/budget/sheet";
import { BUDGET_SECTIONS, type BudgetLine, type BudgetSection } from "@/lib/db/types";
import { OPTIONS } from "@/lib/labels";
import type { Currency } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * A project's line-item budget, laid out like a traditional production
 * budget: sections, then lines of units × time × rate = estimate, with the
 * actual and the difference beside each. Every cell is editable in place and
 * saves when you leave it (Enter moves down a row). Totals update as you type
 * and the saved figures feed the rest of the hub.
 */
export type SheetLineRow = Pick<
  BudgetLine,
  "id" | "category" | "description" | "estimate" | "actual" | "sortOrder" | "units" | "unitLabel" | "time" | "timeLabel" | "rate" | "notes" | "createdAt" | "final"
>;

const SECTION_LABEL = Object.fromEntries(OPTIONS.budgetSection.map((o) => [o.value, o.label])) as Record<BudgetSection, string>;
type Column = "description" | "units" | "unitLabel" | "time" | "timeLabel" | "rate" | "estimate" | "actual" | "notes";

function money(cents: number, currency: Currency, whole = false) {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(cents / 100);
}
const plainNumber = (value: number | null) => (value === null || value === undefined ? "" : String(value));
const centsToInput = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2).replace(/\.00$/, ""));
function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[^0-9.\-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function order(a: SheetLineRow, b: SheetLineRow) {
  const s = BUDGET_SECTIONS.indexOf(sectionOf(a.category)) - BUDGET_SECTIONS.indexOf(sectionOf(b.category));
  if (s) return s;
  return (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || a.createdAt.localeCompare(b.createdAt);
}

export function BudgetSheet({
  projectId,
  projectName,
  lines: initial,
  feePct: initialFee,
  insurancePct: initialInsurance,
  currency,
  agreed,
}: {
  projectId: string;
  projectName: string;
  lines: SheetLineRow[];
  feePct: number | null;
  insurancePct: number | null;
  currency: Currency;
  /** The budget on record before the sheet, shown when the sheet is empty. */
  agreed: number | null;
}) {
  const router = useRouter();
  const [lines, setLines] = useState(() => [...initial].sort(order));
  const [feePct, setFeePct] = useState(initialFee);
  const [insurancePct, setInsurancePct] = useState(initialInsurance);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(0);
  const [pending, start] = useTransition();
  const focusNext = useRef<string | null>(null);
  const table = useRef<HTMLTableElement>(null);

  // Fresh figures from the server (after a save or a reload) replace the local copy.
  const [seen, setSeen] = useState({ initial, initialFee, initialInsurance });
  if (seen.initial !== initial || seen.initialFee !== initialFee || seen.initialInsurance !== initialInsurance) {
    setSeen({ initial, initialFee, initialInsurance });
    setLines([...initial].sort(order));
    setFeePct(initialFee);
    setInsurancePct(initialInsurance);
  }
  useEffect(() => {
    if (!focusNext.current) return;
    const input = table.current?.querySelector<HTMLInputElement>(`[data-line="${focusNext.current}"][data-col="description"]`);
    if (input) {
      input.focus();
      input.select();
      focusNext.current = null;
    }
  }, [lines]);

  const totals = useMemo(() => sheetTotals(lines, feePct, insurancePct, currency), [lines, feePct, insurancePct, currency]);
  const sections = BUDGET_SECTIONS.filter((section) => lines.some((line) => sectionOf(line.category) === section));
  const emptySections = BUDGET_SECTIONS.filter((section) => !sections.includes(section));

  async function run<T extends { ok: boolean }>(work: () => Promise<T>): Promise<T | null> {
    setSaving((n) => n + 1);
    try {
      const result = await work();
      if (!result.ok) {
        setError((result as unknown as { error: string }).error);
        router.refresh();
        return null;
      }
      setError(null);
      router.refresh();
      return result;
    } finally {
      setSaving((n) => n - 1);
    }
  }

  function change(line: SheetLineRow, patch: BudgetLinePatch) {
    // Show the new figures straight away; the server does the same sums.
    setLines((rows) =>
      rows.map((row) => {
        if (row.id !== line.id) return row;
        const next = { ...row };
        const m = (amountCents: number) => ({ amountCents, currency: row.estimate.currency });
        if (patch.description !== undefined) next.description = patch.description;
        if (patch.category !== undefined) next.category = patch.category;
        if (patch.unitLabel !== undefined) next.unitLabel = patch.unitLabel;
        if (patch.timeLabel !== undefined) next.timeLabel = patch.timeLabel;
        if (patch.notes !== undefined) next.notes = patch.notes;
        if (patch.final !== undefined) next.final = patch.final;
        if (patch.actual !== undefined) next.actual = m(patch.actual);
        if (patch.units !== undefined) next.units = patch.units;
        if (patch.time !== undefined) next.time = patch.time;
        if (patch.rate !== undefined) next.rate = patch.rate === null ? null : m(patch.rate);
        if (patch.estimate !== undefined) {
          next.estimate = m(patch.estimate);
          next.rate = null;
        } else if (next.rate && (patch.units !== undefined || patch.time !== undefined || patch.rate !== undefined)) {
          next.estimate = m(lineEstimateCents(next.units, next.time, next.rate.amountCents));
        }
        return next;
      }),
    );
    void run(() => saveBudgetLine(line.id, patch));
  }

  function commit(line: SheetLineRow, column: Column, text: string) {
    const trimmed = text.trim();
    switch (column) {
      case "description":
        if (!trimmed || trimmed === line.description) return;
        return change(line, { description: trimmed });
      case "unitLabel":
      case "timeLabel":
        if ((line[column] ?? "") === trimmed) return;
        return change(line, { [column]: trimmed || null });
      case "notes":
        if ((line.notes ?? "") === trimmed) return;
        return change(line, { notes: trimmed || null });
      case "units":
      case "time": {
        const value = parseAmount(trimmed);
        if (value !== null && value < 0) return;
        if (value === line[column]) return;
        return change(line, { [column]: value });
      }
      case "rate": {
        const value = parseAmount(trimmed);
        const cents = value === null ? null : Math.round(value * 100);
        if (cents !== null && cents < 0) return;
        if (cents === (line.rate?.amountCents ?? null)) return;
        return change(line, { rate: cents });
      }
      case "estimate":
      case "actual": {
        const value = parseAmount(trimmed);
        const cents = Math.max(0, Math.round((value ?? 0) * 100));
        if (cents === line[column].amountCents) return;
        return change(line, { [column]: cents });
      }
    }
  }

  function add(section: BudgetSection) {
    start(async () => {
      const result = await run(() => addBudgetLine(projectId, section));
      if (result && "data" in result && result.data) focusNext.current = (result.data as { id: string }).id;
    });
  }

  function remove(line: SheetLineRow) {
    setLines((rows) => rows.filter((row) => row.id !== line.id));
    void run(() => removeBudgetLine(line.id));
  }

  function markups(patch: { feePct?: number | null; insurancePct?: number | null }) {
    if (patch.feePct !== undefined) setFeePct(patch.feePct);
    if (patch.insurancePct !== undefined) setInsurancePct(patch.insurancePct);
    void run(() => setBudgetMarkups(projectId, patch));
  }

  function download() {
    const rows: (string | number)[][] = [[projectName], [], ["Section", "Line", "Units", "", "Time", "", "Rate", "Estimate", "Actual", "Difference", "Notes"]];
    const amount = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
    for (const section of sections) {
      const mine = lines.filter((line) => sectionOf(line.category) === section);
      for (const line of mine) {
        rows.push([
          SECTION_LABEL[section],
          line.description,
          plainNumber(line.units),
          line.unitLabel ?? "",
          plainNumber(line.time),
          line.timeLabel ?? "",
          amount(line.rate?.amountCents ?? null),
          amount(line.estimate.amountCents),
          amount(line.actual.amountCents),
          line.actual.amountCents ? amount(line.actual.amountCents - line.estimate.amountCents) : "",
          line.notes ?? "",
        ]);
      }
      const sub = totals.bySection.find((row) => row.section === section)!;
      rows.push(["", `${SECTION_LABEL[section]} total`, "", "", "", "", "", amount(sub.estimate), amount(sub.actual), "", ""]);
    }
    rows.push([]);
    rows.push(["", "Subtotal", "", "", "", "", "", amount(totals.subtotal), amount(totals.actualLines)]);
    rows.push(["", `Production fee (${Math.round((feePct ?? 0) * 100) / 100}%)`, "", "", "", "", "", amount(totals.fee)]);
    rows.push(["", `Insurance (${insurancePct ?? 0}%)`, "", "", "", "", "", amount(totals.insurance), amount(totals.actualCost - totals.actualLines)]);
    rows.push(["", "Total", "", "", "", "", "", amount(totals.total), amount(totals.actualCost)]);
    rows.push(["", "Forecast cost at wrap", "", "", "", "", "", "", amount(totals.forecastCost)]);
    rows.push(["", "Margin at forecast", "", "", "", "", "", amount(totals.margin)]);
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.replace(/[^\w\- ]+/g, "").trim() || "budget"} budget.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!lines.length) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-6" data-testid="budget-empty">
        <h3 className="text-base font-semibold">No budget lines yet</h3>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Start from the standard lines for this project&apos;s package: pre-production, the shoot crew × shoot days, equipment, post, travel and music, priced from the rate card.
          {agreed ? ` The production fee is set so the total matches the agreed ${money(agreed, currency, true)}.` : ""} You can change, add or remove any line afterwards.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={pending} onClick={() => start(async () => void (await run(() => startBudget(projectId))))}>
            {pending && <Loader2 className="size-3.5 animate-spin" />}
            Start from the standard lines
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => add("production")}>
            Start with a blank line
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  const over = totals.forecastCost > totals.total;
  return (
    <div className="flex flex-col gap-4" data-testid="budget-sheet">
      <StatRow columns={4}>
        <StatTile label="Budget (client total)" value={money(totals.total, currency, true)} hint={`${money(totals.subtotal, currency, true)} costs + fee and insurance`} testId="budget-total" />
        <StatTile label="Spent so far" value={money(totals.actualCost, currency, true)} hint={totals.total ? `${Math.round((totals.actualCost / totals.total) * 100)}% of budget` : undefined} testId="budget-spent" />
        <StatTile label="Forecast cost at wrap" value={money(totals.forecastCost, currency, true)} hint={over ? "Over budget" : "Within budget"} tone={over ? "bad" : "good"} testId="budget-forecast" />
        <StatTile label="Margin at forecast" value={`${totals.marginPct}%`} hint={money(totals.margin, currency, true)} tone={totals.margin < 0 ? "bad" : totals.marginPct < 15 ? "warn" : "good"} />
      </StatRow>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>
          Click any cell to change it; it saves when you leave the cell. Units × time × rate makes the estimate; type straight into Estimate for a lump sum. These totals are this project&apos;s budget, spend and forecast everywhere in the hub.
        </span>
        <span className="flex items-center gap-2">
          {saving > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs">
              <Loader2 className="size-3 animate-spin" /> Saving
            </span>
          ) : (
            <span className="text-xs">All changes saved</span>
          )}
          <Button size="sm" variant="outline" onClick={download}>
            <Download className="size-3.5" /> Download (.csv)
          </Button>
        </span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table ref={table} className="w-full min-w-[76rem] border-collapse text-sm" data-testid="budget-table">
          <thead>
            <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
              <th className="min-w-[16rem] px-3 py-2 font-medium">Line</th>
              <th className="w-16 px-2 py-2 text-right font-medium">Units</th>
              <th className="w-[4.5rem] px-2 py-2 font-medium" />
              <th className="w-16 px-2 py-2 text-right font-medium">Time</th>
              <th className="w-[4.5rem] px-2 py-2 font-medium" />
              <th className="w-28 px-2 py-2 text-right font-medium">Rate</th>
              <th className="w-32 px-2 py-2 text-right font-medium">Estimate</th>
              <th className="w-32 px-2 py-2 text-right font-medium">Actual</th>
              <th className="w-14 px-1 py-2 text-center font-medium" title="Tick when every cost for the line is in. Until then the forecast counts the estimate, or the actual once it's higher.">Final</th>
              <th className="w-28 px-2 py-2 text-right font-medium">Difference</th>
              <th className="w-44 px-2 py-2 font-medium">Notes</th>
              <th className="w-28 px-2 py-2" aria-label="Section and remove" />
            </tr>
          </thead>
          {sections.map((section) => {
            const mine = lines.filter((line) => sectionOf(line.category) === section);
            const sub = totals.bySection.find((row) => row.section === section)!;
            return (
              <tbody key={section} data-testid="budget-section">
                <tr className="border-b bg-secondary/60">
                  <th colSpan={12} className="px-3 py-1.5 text-left text-xs font-semibold uppercase tracking-[0.08em]">
                    {SECTION_LABEL[section]}
                  </th>
                </tr>
                {mine.map((line) => (
                  <LineRow key={line.id} line={line} currency={currency} onCommit={commit} onMove={(category) => change(line, { category })} onFinal={(final) => change(line, { final })} onRemove={() => remove(line)} />
                ))}
                <tr className="border-b">
                  <td className="px-2 py-1">
                    <button type="button" className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => add(section)} disabled={pending}>
                      <Plus className="size-3.5" /> Add line
                    </button>
                  </td>
                  <td colSpan={5} className="px-2 py-1 text-right text-xs font-medium text-muted-foreground">
                    {SECTION_LABEL[section]} total
                  </td>
                  <td className="px-2 py-1 text-right font-semibold tabular-nums">{money(sub.estimate, currency)}</td>
                  <td className="px-2 py-1 text-right font-semibold tabular-nums">{money(sub.actual, currency)}</td>
                  <td />
                  <td className="px-2 py-1 text-right tabular-nums">
                    <Difference estimate={mine.reduce((sum, line) => sum + (line.actual.amountCents ? line.estimate.amountCents : 0), 0)} actual={sub.actual} currency={currency} />
                  </td>
                  <td colSpan={2} />
                </tr>
              </tbody>
            );
          })}
          <tfoot className="text-sm">
            <tr className="border-t-2">
              <td colSpan={6} className="px-3 py-2 text-right font-medium">
                Subtotal
              </td>
              <td className="px-2 py-2 text-right font-semibold tabular-nums" data-testid="budget-subtotal">
                {money(totals.subtotal, currency)}
              </td>
              <td className="px-2 py-2 text-right font-semibold tabular-nums">{money(totals.actualLines, currency)}</td>
              <td colSpan={4} />
            </tr>
            <tr>
              <td colSpan={6} className="px-3 py-1.5 text-right">
                <PctInput label="Production fee" value={feePct} onCommit={(value) => markups({ feePct: value })} />
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums">{money(totals.fee, currency)}</td>
              <td colSpan={5} />
            </tr>
            <tr>
              <td colSpan={6} className="px-3 py-1.5 text-right">
                <PctInput label="Production insurance" value={insurancePct} onCommit={(value) => markups({ insurancePct: value })} />
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums">{money(totals.insurance, currency)}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{money(totals.actualCost - totals.actualLines, currency)}</td>
              <td colSpan={4} />
            </tr>
            <tr className="border-t bg-muted/30">
              <td colSpan={6} className="px-3 py-2 text-right font-semibold">
                Total
              </td>
              <td className="px-2 py-2 text-right text-base font-semibold tabular-nums">{money(totals.total, currency)}</td>
              <td className="px-2 py-2 text-right text-base font-semibold tabular-nums">{money(totals.actualCost, currency)}</td>
              <td colSpan={4} className="px-2 py-2 text-xs text-muted-foreground" data-testid="budget-forecast">
                Forecast cost at wrap {money(totals.forecastCost, currency)} (each line at its estimate, or its actual once that&apos;s higher or the line is ticked Final)
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {emptySections.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Add a line to another section:
          {emptySections.map((section) => (
            <Button key={section} size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => add(section)} disabled={pending}>
              <Plus className="size-3" /> {SECTION_LABEL[section]}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function Difference({ estimate, actual, currency }: { estimate: number; actual: number; currency: Currency }) {
  if (!actual) return <span className="text-muted-foreground">—</span>;
  const diff = actual - estimate;
  if (!diff) return <span className="text-muted-foreground">On budget</span>;
  return (
    <span className={diff > 0 ? "text-destructive" : "text-success"} title={diff > 0 ? "Over the estimate" : "Under the estimate"}>
      {diff > 0 ? "+" : "−"}
      {money(Math.abs(diff), currency)}
    </span>
  );
}

function LineRow({
  line,
  currency,
  onCommit,
  onMove,
  onFinal,
  onRemove,
}: {
  line: SheetLineRow;
  currency: Currency;
  onCommit: (line: SheetLineRow, column: Column, text: string) => void;
  onMove: (section: BudgetSection) => void;
  onFinal: (final: boolean) => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const cell = (column: Column, value: string, shown: string, opts: { align?: "right"; placeholder?: string; title?: string; muted?: boolean } = {}) => (
    <Cell lineId={line.id} column={column} value={value} shown={shown} align={opts.align} placeholder={opts.placeholder} title={opts.title} muted={opts.muted} onCommit={(text) => onCommit(line, column, text)} />
  );
  const lump = !line.rate;
  return (
    <tr className="group/row border-b hover:bg-accent/30" data-testid="budget-line">
      <td className="px-1 py-0.5">{cell("description", line.description, line.description)}</td>
      <td className="px-1 py-0.5">{cell("units", plainNumber(line.units), plainNumber(line.units), { align: "right", muted: lump })}</td>
      <td className="px-1 py-0.5">{cell("unitLabel", line.unitLabel ?? "", line.unitLabel ?? "", { placeholder: "crew", muted: true })}</td>
      <td className="px-1 py-0.5">{cell("time", plainNumber(line.time), plainNumber(line.time), { align: "right", muted: lump })}</td>
      <td className="px-1 py-0.5">{cell("timeLabel", line.timeLabel ?? "", line.timeLabel ?? "", { placeholder: "days", muted: true })}</td>
      <td className="px-1 py-0.5">
        {cell("rate", centsToInput(line.rate?.amountCents ?? null), line.rate ? money(line.rate.amountCents, currency) : "", { align: "right", placeholder: "lump sum", title: "Cost per unit per day (or hour, or each)" })}
      </td>
      <td className="px-1 py-0.5">
        {cell("estimate", centsToInput(line.estimate.amountCents), money(line.estimate.amountCents, currency), {
          align: "right",
          title: lump ? "A lump sum" : "Units × time × rate. Type a figure here to make it a lump sum.",
        })}
      </td>
      <td className="px-1 py-0.5">{cell("actual", line.actual.amountCents ? centsToInput(line.actual.amountCents) : "", line.actual.amountCents ? money(line.actual.amountCents, currency) : "", { align: "right", placeholder: "—" })}</td>
      <td className="px-1 py-0.5 text-center">
        <input type="checkbox" aria-label={`${line.description}: all costs in`} className="size-4 accent-current" checked={Boolean(line.final)} onChange={(event) => onFinal(event.target.checked)} />
      </td>
      <td className="px-2 py-0.5 text-right tabular-nums">
        <Difference estimate={line.estimate.amountCents} actual={line.actual.amountCents} currency={currency} />
      </td>
      <td className="px-1 py-0.5">{cell("notes", line.notes ?? "", line.notes ?? "", { placeholder: "" })}</td>
      <td className="px-1 py-0.5 text-right">
        <span className="inline-flex items-center gap-1">
          <select
            aria-label="Section"
            title="Move to another section"
            className="h-7 w-16 rounded border-0 bg-transparent text-xs text-muted-foreground opacity-0 focus:opacity-100 group-hover/row:opacity-100"
            value={sectionOf(line.category)}
            onChange={(event) => onMove(event.target.value as BudgetSection)}
          >
            {BUDGET_SECTIONS.map((section) => (
              <option key={section} value={section}>
                {SECTION_LABEL[section]}
              </option>
            ))}
          </select>
          {confirming ? (
            <span className="inline-flex items-center gap-1 text-xs">
              <button type="button" className="rounded bg-destructive px-1.5 py-0.5 font-medium text-white" onClick={onRemove}>
                Remove
              </button>
              <button type="button" className="px-1 text-muted-foreground" onClick={() => setConfirming(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button
              type="button"
              aria-label={`Remove ${line.description}`}
              className="grid size-7 place-items-center rounded text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus:opacity-100 group-hover/row:opacity-100"
              onClick={() => setConfirming(true)}
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </span>
      </td>
    </tr>
  );
}

/** One editable cell: shows the formatted value, edits the raw one, saves on blur. Enter moves down. */
function Cell({
  lineId,
  column,
  value,
  shown,
  align,
  placeholder,
  title,
  muted,
  onCommit,
}: {
  lineId: string;
  column: Column;
  value: string;
  shown: string;
  align?: "right";
  placeholder?: string;
  title?: string;
  muted?: boolean;
  onCommit: (text: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(value);
  const cancelled = useRef(false);
  return (
    <input
      data-line={lineId}
      data-col={column}
      aria-label={column}
      title={title}
      className={cn(
        "h-8 w-full min-w-0 rounded border border-transparent bg-transparent px-1.5 text-sm outline-none hover:border-border focus:border-ring focus:bg-background",
        align === "right" && "text-right tabular-nums",
        muted && !focused && "text-muted-foreground",
      )}
      inputMode={column === "description" || column === "notes" || column === "unitLabel" || column === "timeLabel" ? "text" : "decimal"}
      placeholder={placeholder}
      value={focused ? draft : shown}
      onFocus={(event) => {
        setDraft(value);
        setFocused(true);
        cancelled.current = false;
        const target = event.currentTarget;
        requestAnimationFrame(() => target.select());
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setFocused(false);
        if (!cancelled.current) onCommit(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          cancelled.current = true;
          event.currentTarget.blur();
        } else if (event.key === "Enter") {
          event.preventDefault();
          const inputs = Array.from(event.currentTarget.closest("table")?.querySelectorAll<HTMLInputElement>(`input[data-col="${column}"]`) ?? []);
          const next = inputs[inputs.indexOf(event.currentTarget) + (event.shiftKey ? -1 : 1)];
          if (next) next.focus();
          else event.currentTarget.blur();
        }
      }}
    />
  );
}

function PctInput({ label, value, onCommit }: { label: string; value: number | null; onCommit: (value: number | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="inline-flex items-center justify-end gap-2">
      {label}
      <span className="inline-flex items-center rounded border px-1.5">
        <input
          aria-label={`${label} %`}
          inputMode="decimal"
          className="h-7 w-12 bg-transparent text-right tabular-nums outline-none"
          value={draft ?? (value === null ? "" : String(Math.round(value * 100) / 100))}
          placeholder="0"
          onFocus={() => setDraft(value === null ? "" : String(Math.round(value * 100) / 100))}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
            if (draft === null) return;
            const parsed = parseAmount(draft);
            setDraft(null);
            const next = parsed === null ? null : Math.min(500, Math.max(0, Math.round(parsed * 100) / 100));
            // Leave an exact matched fee alone unless the figure shown was changed.
            if (next !== (value === null ? null : Math.round(value * 100) / 100)) onCommit(next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        %
      </span>
    </label>
  );
}

