import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

/**
 * The hub's own call sheet PDF, in the Maverick house style, made from the
 * plain-text call sheet (lib/production/call-sheet.ts). Used when no Word
 * template has been uploaded, or when the template can't be turned into a
 * PDF (Google not connected). Pure JS, so it works with zero keys.
 */

const INK = rgb(0x1c / 255, 0x1b / 255, 0x19 / 255);
const CREAM = rgb(0xef / 255, 0xe7 / 255, 0xd6 / 255);
const STONE = rgb(0x6e / 255, 0x68 / 255, 0x5e / 255);
const RULE = rgb(0xa5 / 255, 0x9e / 255, 0x90 / 255);

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;

/** Standard PDF fonts only cover Western European characters: swap or drop the rest. */
export function pdfSafe(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/•/g, "-")
    .replace(/…/g, "...")
    .replace(/\t/g, "  ")
    .replace(/[^\n\x20-\x7e -ÿ€]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = text.split(/(\s+)/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current + word;
    if (font.widthOfTextAtSize(next.trimEnd(), size) <= width || !current.trim()) {
      current = next;
      continue;
    }
    lines.push(current.trimEnd());
    current = word.trimStart();
    // A single word longer than the line (a long link): break it by characters.
    while (font.widthOfTextAtSize(current, size) > width) {
      let cut = current.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(current.slice(0, cut), size) > width) cut--;
      lines.push(current.slice(0, cut));
      current = current.slice(cut);
    }
  }
  if (current.trim()) lines.push(current.trimEnd());
  return lines.length ? lines : [""];
}

const isHeading = (line: string) => /^[A-Z][A-Z &]+$/.test(line.trim()) && line.trim().length <= 30;

export async function callSheetPdf(text: string, opts: { aiNote?: boolean } = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(pdfSafe(text.split("\n")[0] ?? "Call sheet"));
  pdf.setProducer("Rooster Production Hub");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const lines = pdfSafe(text).split("\n");
  const [title = "CALL SHEET", subtitle = "", ...body] = lines;
  const contentWidth = A4.width - MARGIN * 2;

  let page: PDFPage = pdf.addPage([A4.width, A4.height]);
  let y = A4.height;

  // Header band.
  page.drawRectangle({ x: 0, y: A4.height - 96, width: A4.width, height: 96, color: INK });
  page.drawText("M", { x: MARGIN, y: A4.height - 62, size: 28, font: bold, color: CREAM });
  const titleLines = wrap(title, bold, 15, contentWidth - 40);
  titleLines.slice(0, 2).forEach((line, index) => page.drawText(line, { x: MARGIN + 36, y: A4.height - 42 - index * 18, size: 15, font: bold, color: CREAM }));
  page.drawText(subtitle, { x: MARGIN + 36, y: A4.height - 42 - Math.min(titleLines.length, 2) * 18 - 2, size: 10, font: regular, color: RULE });
  y = A4.height - 96 - 28;

  const newPage = () => {
    page = pdf.addPage([A4.width, A4.height]);
    y = A4.height - MARGIN;
  };

  for (const raw of body) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      y -= 6;
      continue;
    }
    if (isHeading(line)) {
      if (y < MARGIN + 60) newPage();
      y -= 8;
      page.drawText(line.trim(), { x: MARGIN, y, size: 9, font: bold, color: STONE });
      y -= 5;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: A4.width - MARGIN, y }, thickness: 0.5, color: RULE });
      y -= 13;
      continue;
    }
    const labelMatch = line.match(/^([A-Za-z&' ]{2,28}):\s(.+)$/);
    const parts = labelMatch ? wrap(labelMatch[2], regular, 10.5, contentWidth - 120) : wrap(line, regular, 10.5, contentWidth);
    for (const [index, part] of parts.entries()) {
      if (y < MARGIN + 20) newPage();
      if (labelMatch) {
        if (index === 0) page.drawText(labelMatch[1], { x: MARGIN, y, size: 10.5, font: bold, color: INK });
        page.drawText(part, { x: MARGIN + 120, y, size: 10.5, font: regular, color: INK });
      } else {
        page.drawText(part, { x: MARGIN, y, size: 10.5, font: regular, color: INK });
      }
      y -= 14.5;
    }
  }

  const pages = pdf.getPages();
  pages.forEach((p, index) => {
    const footer = `${opts.aiNote ? "Safety notes drafted with AI and checked by the producer.  " : ""}Page ${index + 1} of ${pages.length}`;
    p.drawText(footer, { x: MARGIN, y: 24, size: 8, font: regular, color: STONE });
  });
  return pdf.save();
}
