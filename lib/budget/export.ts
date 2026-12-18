import { readFile } from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

import { formatDate } from "@/lib/dates";
import type { BudgetLine, ProjectFinancials } from "@/lib/db/types";
import { OPTIONS } from "@/lib/labels";
import type { Currency } from "@/lib/money";
import { sectionOf, sheetTotals, type SheetTotals } from "./sheet";
import { BUDGET_SECTIONS, type BudgetSection } from "@/lib/db/types";

/**
 * A project's budget sheet as a download: CSV (opens in Excel or Google
 * Sheets) and a PDF in the Maverick call sheet house style (ink header band
 * with the M monogram, cream column heads, Figtree). Built from the same
 * sums as the Budget tab, so the files always match the screen.
 */

export type BudgetExport = {
  projectName: string;
  clientName: string;
  producer: string;
  dates: string;
  currency: Currency;
  feePct: number;
  insurancePct: number;
  sections: { section: BudgetSection; label: string; lines: BudgetLine[]; estimate: number; actual: number }[];
  totals: SheetTotals;
  generatedOn: string;
};

const SECTION_LABEL = Object.fromEntries(OPTIONS.budgetSection.map((o) => [o.value, o.label])) as Record<BudgetSection, string>;
const pct = (value: number) => `${Math.round(value * 100) / 100}%`;

export function buildBudgetExport(input: {
  projectName: string;
  clientName: string;
  producer: string;
  dates: string;
  lines: BudgetLine[];
  fin: ProjectFinancials | undefined;
  currency: Currency;
  now?: Date;
}): BudgetExport {
  const order = (a: BudgetLine, b: BudgetLine) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || a.createdAt.localeCompare(b.createdAt);
  const feePct = input.fin?.feePct ?? 0;
  const insurancePct = input.fin?.insurancePct ?? 0;
  const totals = sheetTotals(input.lines, feePct, insurancePct, input.currency);
  const sections = BUDGET_SECTIONS.map((section) => {
    const lines = input.lines.filter((line) => sectionOf(line.category) === section).sort(order);
    const sub = totals.bySection.find((row) => row.section === section)!;
    return { section, label: SECTION_LABEL[section], lines, estimate: sub.estimate, actual: sub.actual };
  }).filter((row) => row.lines.length);
  return {
    projectName: input.projectName,
    clientName: input.clientName,
    producer: input.producer,
    dates: input.dates,
    currency: input.currency,
    feePct,
    insurancePct,
    sections,
    totals,
    generatedOn: formatDate(input.now ?? new Date()),
  };
}

export function budgetFileName(model: BudgetExport, ext: "csv" | "pdf") {
  const base = `${model.projectName} budget`.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim();
  return `${base}.${ext}`;
}

/* ------------------------------------------------------------------ */
/* CSV                                                                  */
/* ------------------------------------------------------------------ */

const amount = (cents: number | null | undefined) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2));
const qty = (value: number | null) => (value === null || value === undefined ? "" : String(value));

export function budgetCsv(model: BudgetExport): string {
  const rows: (string | number)[][] = [
    [model.projectName],
    [`Client: ${model.clientName}`],
    [`Producer: ${model.producer}`],
    [`Dates: ${model.dates}`],
    [`Currency: ${model.currency}`, `Downloaded ${model.generatedOn}`],
    [],
    ["Section", "Line", "Units", "Unit", "Time", "Per", "Rate", "Estimate", "Actual", "Difference", "Notes"],
  ];
  for (const section of model.sections) {
    for (const line of section.lines) {
      rows.push([
        section.label,
        line.description,
        qty(line.units),
        line.unitLabel ?? "",
        qty(line.time),
        line.timeLabel ?? "",
        amount(line.rate?.amountCents),
        amount(line.estimate.amountCents),
        line.actual.amountCents ? amount(line.actual.amountCents) : "",
        line.actual.amountCents ? amount(line.actual.amountCents - line.estimate.amountCents) : "",
        line.notes ?? "",
      ]);
    }
    rows.push(["", `${section.label} total`, "", "", "", "", "", amount(section.estimate), amount(section.actual), "", ""]);
  }
  const t = model.totals;
  rows.push(
    [],
    ["", "Subtotal", "", "", "", "", "", amount(t.subtotal), amount(t.actualLines)],
    ["", `Production fee (${pct(model.feePct)})`, "", "", "", "", "", amount(t.fee)],
    ["", `Production insurance (${pct(model.insurancePct)})`, "", "", "", "", "", amount(t.insurance), amount(t.actualCost - t.actualLines)],
    ["", "Total", "", "", "", "", "", amount(t.total), amount(t.actualCost)],
    ["", "Forecast cost at wrap", "", "", "", "", "", "", amount(t.forecastCost)],
    ["", `Margin at forecast (${t.marginPct}%)`, "", "", "", "", "", amount(t.margin)],
  );
  // Excel opens a UTF-8 file with a BOM correctly (€, £, Irish names).
  return "\ufeff" + rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n") + "\r\n";
}

/* ------------------------------------------------------------------ */
/* PDF                                                                  */
/* ------------------------------------------------------------------ */

const INK = rgb(0x1c / 255, 0x1b / 255, 0x19 / 255);
const CREAM = rgb(0xef / 255, 0xe7 / 255, 0xd6 / 255);
const STONE = rgb(0x6e / 255, 0x68 / 255, 0x5e / 255);
const SAND = rgb(0xa5 / 255, 0x9e / 255, 0x90 / 255);
const PAPER = rgb(0xf8 / 255, 0xf5 / 255, 0xee / 255);
const RED = rgb(0xa8 / 255, 0x32 / 255, 0x2d / 255);
const GREEN = rgb(0x4a / 255, 0x6b / 255, 0x4f / 255);

/** A4 landscape: room for every column of a production budget. */
const PAGE = { width: 841.89, height: 595.28 };
const M = 32;
const ASSETS = path.join(process.cwd(), "lib", "budget", "assets");

type Col = { key: string; label: string; width: number; align: "left" | "right" };
const COLS: Col[] = [
  { key: "line", label: "Line", width: 196, align: "left" },
  { key: "units", label: "Units", width: 64, align: "right" },
  { key: "time", label: "Time", width: 70, align: "right" },
  { key: "rate", label: "Rate", width: 72, align: "right" },
  { key: "estimate", label: "Estimate", width: 84, align: "right" },
  { key: "actual", label: "Actual", width: 84, align: "right" },
  { key: "diff", label: "Difference", width: 78, align: "right" },
  { key: "notes", label: "Notes", width: 0, align: "left" },
];
COLS[COLS.length - 1].width = PAGE.width - M * 2 - COLS.slice(0, -1).reduce((sum, col) => sum + col.width, 0);

function fit(text: string, font: PDFFont, size: number, width: number): string {
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  let cut = text.length;
  while (cut > 1 && font.widthOfTextAtSize(`${text.slice(0, cut)}…`, size) > width) cut--;
  return `${text.slice(0, cut).trimEnd()}…`;
}

export async function budgetPdf(model: BudgetExport): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`${model.projectName}: budget`);
  pdf.setAuthor("Maverick Social");
  pdf.setProducer("Rooster Production Hub");
  const [regularBytes, boldBytes, logoBytes] = await Promise.all([
    readFile(path.join(ASSETS, "Figtree-400.ttf")),
    readFile(path.join(ASSETS, "Figtree-700.ttf")),
    readFile(path.join(ASSETS, "maverick-monogram.png")),
  ]);
  const regular = await pdf.embedFont(regularBytes, { subset: true });
  const bold = await pdf.embedFont(boldBytes, { subset: true });
  const logo = await pdf.embedPng(logoBytes);
  const money = (cents: number) =>
    new Intl.NumberFormat("en-IE", { style: "currency", currency: model.currency, minimumFractionDigits: 2 }).format(cents / 100);

  let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height]);
  let y = 0;

  const text = (value: string, x: number, at: number, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; align?: "left" | "right"; width?: number } = {}) => {
    const size = opts.size ?? 8.5;
    const font = opts.font ?? regular;
    const shown = opts.width ? fit(value, font, size, opts.width) : value;
    const w = font.widthOfTextAtSize(shown, size);
    page.drawText(shown, { x: opts.align === "right" && opts.width ? x + opts.width - w : x, y: at, size, font, color: opts.color ?? INK });
  };

  const header = (first: boolean) => {
    const band = first ? 84 : 44;
    page.drawRectangle({ x: 0, y: PAGE.height - band, width: PAGE.width, height: band, color: INK });
    drawLogo(page, logo, M, PAGE.height - band / 2 - (first ? 17 : 12), first ? 34 : 24);
    const left = M + (first ? 46 : 34);
    if (first) {
      text("MAVERICK SOCIAL", left, PAGE.height - 30, { size: 7.5, font: bold, color: CREAM });
      text("BUDGET", left + bold.widthOfTextAtSize("MAVERICK SOCIAL", 7.5) + 10, PAGE.height - 30, { size: 7.5, font: bold, color: SAND });
      text(model.projectName, left, PAGE.height - 50, { size: 15, font: bold, color: CREAM, width: 470 });
      text(model.clientName, left, PAGE.height - 66, { size: 9, color: SAND, width: 470 });
      text(model.dates, PAGE.width - M - 250, PAGE.height - 44, { size: 11, font: bold, color: CREAM, align: "right", width: 250 });
      text(`Producer ${model.producer}  ·  As at ${model.generatedOn}`, PAGE.width - M - 250, PAGE.height - 60, { size: 8, font: bold, color: SAND, align: "right", width: 250 });
    } else {
      text(model.projectName, left, PAGE.height - 27, { size: 10, font: bold, color: CREAM, width: 500 });
      text("BUDGET (CONTINUED)", PAGE.width - M - 200, PAGE.height - 27, { size: 7.5, font: bold, color: SAND, align: "right", width: 200 });
    }
    y = PAGE.height - band - 14;
  };

  const columnHeads = () => {
    page.drawRectangle({ x: M, y: y - 6, width: PAGE.width - M * 2, height: 16, color: CREAM });
    let x = M;
    for (const col of COLS) {
      text(col.label.toUpperCase(), x + 5, y, { size: 6.5, font: bold, color: STONE, align: col.align, width: col.width - 10 });
      x += col.width;
    }
    y -= 18;
  };

  const ensure = (needed: number) => {
    if (y - needed < M + 18) {
      page = pdf.addPage([PAGE.width, PAGE.height]);
      header(false);
      columnHeads();
    }
  };

  const rule = (at: number, color = SAND, thickness = 0.4) => page.drawLine({ start: { x: M, y: at }, end: { x: PAGE.width - M, y: at }, thickness, color });

  header(true);

  // Summary strip, like the call sheet's key facts row.
  const t = model.totals;
  const facts: [string, string, ReturnType<typeof rgb>?][] = [
    ["Budget (client total)", money(t.total)],
    ["Spent so far", money(t.actualCost)],
    ["Forecast cost at wrap", money(t.forecastCost), t.forecastCost > t.total ? RED : undefined],
    ["Margin at forecast", `${money(t.margin)}  (${t.marginPct}%)`, t.margin < 0 ? RED : undefined],
  ];
  const factWidth = (PAGE.width - M * 2) / facts.length;
  page.drawRectangle({ x: M, y: y - 24, width: PAGE.width - M * 2, height: 34, color: PAPER, borderColor: SAND, borderWidth: 0.4 });
  facts.forEach(([label, value, color], index) => {
    const x = M + index * factWidth + 10;
    text(label.toUpperCase(), x, y, { size: 6.5, font: bold, color: STONE });
    text(value, x, y - 15, { size: 11, font: bold, color: color ?? INK, width: factWidth - 20 });
  });
  y -= 44;

  columnHeads();

  for (const section of model.sections) {
    ensure(18 + 15 * Math.min(2, section.lines.length));
    page.drawRectangle({ x: M, y: y - 5, width: PAGE.width - M * 2, height: 15, color: INK });
    text(section.label.toUpperCase(), M + 5, y, { size: 7.5, font: bold, color: CREAM });
    y -= 16;
    for (const line of section.lines) {
      ensure(15);
      const lump = !line.rate;
      const diff = line.actual.amountCents ? line.actual.amountCents - line.estimate.amountCents : null;
      const cells: Record<string, { value: string; color?: ReturnType<typeof rgb> }> = {
        line: { value: line.description },
        units: { value: lump ? "" : [qty(line.units), line.unitLabel ?? ""].filter(Boolean).join(" ") },
        time: { value: lump ? "" : [qty(line.time), line.timeLabel ?? ""].filter(Boolean).join(" ") },
        rate: { value: line.rate ? money(line.rate.amountCents) : "lump sum", color: lump ? STONE : undefined },
        estimate: { value: money(line.estimate.amountCents) },
        actual: { value: line.actual.amountCents ? money(line.actual.amountCents) : "–", color: line.actual.amountCents ? undefined : STONE },
        diff: { value: diff === null ? "" : diff === 0 ? "On budget" : `${diff > 0 ? "+" : "−"}${money(Math.abs(diff))}`, color: diff === null || diff === 0 ? STONE : diff > 0 ? RED : GREEN },
        notes: { value: line.notes ?? "", color: STONE },
      };
      let x = M;
      for (const col of COLS) {
        const cell = cells[col.key];
        text(cell.value, x + 5, y, { size: 8.5, color: cell.color, align: col.align, width: col.width - 10 });
        x += col.width;
      }
      rule(y - 5);
      y -= 15;
    }
    ensure(15);
    const at = (key: string) => {
      let x = M;
      for (const col of COLS) {
        if (col.key === key) return { x: x + 5, width: col.width - 10 };
        x += col.width;
      }
      return { x: M, width: 0 };
    };
    const label = at("rate");
    text(`${section.label} total`, label.x - 120, y, { size: 8, font: bold, color: STONE, align: "right", width: label.width + 120 });
    text(money(section.estimate), at("estimate").x, y, { size: 8.5, font: bold, align: "right", width: at("estimate").width });
    text(money(section.actual), at("actual").x, y, { size: 8.5, font: bold, align: "right", width: at("actual").width });
    y -= 20;
  }

  // Totals block, right-aligned under the money columns.
  const rows: [string, string, string, boolean?][] = [
    ["Subtotal", money(t.subtotal), money(t.actualLines)],
    [`Production fee (${pct(model.feePct)})`, money(t.fee), ""],
    [`Production insurance (${pct(model.insurancePct)})`, money(t.insurance), money(t.actualCost - t.actualLines)],
    ["Total", money(t.total), money(t.actualCost), true],
  ];
  ensure(rows.length * 16 + 30);
  const estX = M + COLS.slice(0, 4).reduce((sum, col) => sum + col.width, 0);
  const actX = estX + COLS[4].width;
  rule(y + 8, INK, 0.8);
  for (const [label, estimate, actual, strong] of rows) {
    if (strong) page.drawRectangle({ x: M + 200, y: y - 6, width: actX + COLS[5].width - M - 200, height: 17, color: CREAM });
    text(label, M + 200, y, { size: strong ? 10 : 8.5, font: strong ? bold : regular, align: "right", width: estX - M - 205 });
    text(estimate, estX + 5, y, { size: strong ? 10 : 8.5, font: bold, align: "right", width: COLS[4].width - 10 });
    if (actual) text(actual, actX + 5, y, { size: strong ? 10 : 8.5, font: bold, align: "right", width: COLS[5].width - 10 });
    y -= strong ? 20 : 15;
  }
  text(
    `Forecast cost at wrap ${money(t.forecastCost)}: actuals where entered, estimates for the rest, plus insurance. Estimates are costs before the production fee.`,
    M,
    y - 2,
    { size: 7.5, color: STONE, width: PAGE.width - M * 2 },
  );

  const pages = pdf.getPages();
  pages.forEach((p, index) => {
    const footer = `Internal budget: Leadership & Ops only. Not for clients or crew.   Page ${index + 1} of ${pages.length}`;
    p.drawText(footer, { x: M, y: 16, size: 7, font: regular, color: STONE });
  });
  return pdf.save();
}

function drawLogo(page: PDFPage, logo: PDFImage, x: number, y: number, size: number) {
  page.drawImage(logo, { x, y, width: size, height: size });
}
