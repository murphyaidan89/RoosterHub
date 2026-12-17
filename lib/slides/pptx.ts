import PptxGenJS from "pptxgenjs";

import { formatDate } from "@/lib/dates";
import { BRAND, type Paragraph, type Slide, type SlideDeck } from "./model";

/**
 * Draws a SlideDeck as a 16:9 PowerPoint file in Maverick Social's look:
 * Figtree, near-black slides, cream type, stone for secondary text. Google
 * Drive converts the file into native, editable Google Slides on upload.
 * Shapes and text boxes only (no images), so everything stays editable.
 */

const W = 13.333;
const M = 0.7; // side margin
const CONTENT_TOP = 1.95;
const CONTENT_BOTTOM = 6.7;

type PSlide = PptxGenJS.Slide;
type TextRun = PptxGenJS.TextProps;

const base = { fontFace: BRAND.font, color: BRAND.cream, margin: 0 } as const;

function runs(
  paragraphs: Paragraph[],
  size: number,
  opts: { color?: string; gap?: number } = {},
): TextRun[] {
  const out: TextRun[] = [];
  paragraphs.forEach((paragraph, p) => {
    paragraph.runs.forEach((run, r) => {
      const last = r === paragraph.runs.length - 1;
      out.push({
        text: run.text,
        options: {
          bold: run.bold,
          color: run.link ? BRAND.gold : (opts.color ?? BRAND.cream),
          fontSize: size,
          ...(run.link ? { hyperlink: { url: run.link } } : {}),
          ...(paragraph.bullet ? { bullet: { indent: size * 1.1 } } : {}),
          ...(last && p < paragraphs.length - 1 ? { breakLine: true } : {}),
          paraSpaceAfter: opts.gap ?? size * 0.55,
        },
      });
    });
  });
  return out;
}

function monogram(
  pptx: PptxGenJS,
  slide: PSlide,
  x: number,
  y: number,
  size: number,
  opts: { tile?: boolean } = {},
) {
  if (opts.tile)
    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: size,
      h: size,
      fill: { color: BRAND.cream },
      line: { type: "none" },
      rectRadius: 0.19,
    });
  const scale = size / 64;
  slide.addShape("custGeom" as PptxGenJS.ShapeType, {
    x,
    y,
    w: size,
    h: size,
    fill: { color: opts.tile ? BRAND.black : BRAND.cream },
    line: { type: "none" },
    points: [
      ...BRAND.monogram.map(([px, py], i) => ({
        x: px * scale,
        y: py * scale,
        ...(i === 0 ? { moveTo: true } : {}),
      })),
      { close: true as const },
    ],
  });
}

function chrome(
  pptx: PptxGenJS,
  slide: PSlide,
  deck: SlideDeck,
  s: Slide,
  index: number,
) {
  slide.background = { color: BRAND.black };
  if (s.kicker)
    slide.addText(s.kicker.toUpperCase(), {
      ...base,
      x: M,
      y: 0.5,
      w: 9,
      h: 0.3,
      fontSize: 11,
      color: BRAND.stone,
      charSpacing: 2,
    });
  slide.addText(s.title, {
    ...base,
    x: M,
    y: 0.82,
    w: W - 2 * M - 1.6,
    h: 0.8,
    fontSize: 30,
    bold: true,
    valign: "top",
    fit: "shrink",
  });
  if (s.ai) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: W - M - 1.25,
      y: 0.5,
      w: 1.25,
      h: 0.34,
      fill: { color: "2c2338" },
      line: { color: BRAND.violet, width: 0.75 },
      rectRadius: 0.5,
    });
    slide.addText("AI draft", {
      ...base,
      x: W - M - 1.25,
      y: 0.5,
      w: 1.25,
      h: 0.34,
      fontSize: 10,
      color: BRAND.violet,
      align: "center",
      valign: "middle",
    });
  }
  monogram(pptx, slide, M, 7.0, 0.22, { tile: true });
  slide.addText(`Maverick Social · ${deck.projectName}`, {
    ...base,
    x: M + 0.34,
    y: 7.0,
    w: 8,
    h: 0.22,
    fontSize: 9,
    color: BRAND.stoneDark,
    valign: "middle",
  });
  slide.addText(String(index + 1), {
    ...base,
    x: W - M - 1,
    y: 7.0,
    w: 1,
    h: 0.22,
    fontSize: 9,
    color: BRAND.stoneDark,
    align: "right",
    valign: "middle",
  });
}

function panel(
  pptx: PptxGenJS,
  slide: PSlide,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    fill: { color: BRAND.panel },
    line: { color: BRAND.raised, width: 0.75 },
    rectRadius: 0.08,
  });
}

function draw(
  pptx: PptxGenJS,
  deck: SlideDeck,
  s: Slide,
  index: number,
  madeOn: string,
) {
  const slide = pptx.addSlide();
  switch (s.layout) {
    case "cover": {
      slide.background = { color: BRAND.black };
      monogram(pptx, slide, M, 0.65, 0.9, { tile: true });
      slide.addText(s.deckLabel.toUpperCase(), {
        ...base,
        x: M,
        y: 2.75,
        w: 10,
        h: 0.4,
        fontSize: 14,
        bold: true,
        color: BRAND.gold,
        charSpacing: 3,
      });
      slide.addText(s.title, {
        ...base,
        x: M,
        y: 3.2,
        w: W - 2 * M,
        h: 1.5,
        fontSize: 50,
        bold: true,
        valign: "top",
        fit: "shrink",
      });
      slide.addText(
        s.subtitle.map((line, i) => ({
          text: line,
          options: { breakLine: i < s.subtitle.length - 1, paraSpaceAfter: 6 },
        })),
        {
          ...base,
          x: M,
          y: 4.8,
          w: W - 2 * M,
          h: 1,
          fontSize: 18,
          color: BRAND.stone,
          valign: "top",
        },
      );
      slide.addShape(pptx.ShapeType.line, {
        x: M,
        y: 6.6,
        w: W - 2 * M,
        h: 0,
        line: { color: BRAND.raised, width: 1 },
      });
      slide.addText("Maverick Social", {
        ...base,
        x: M,
        y: 6.75,
        w: 5,
        h: 0.3,
        fontSize: 12,
        bold: true,
      });
      slide.addText(
        `Made in Rooster on ${madeOn}. Edit freely: this file is yours.`,
        {
          ...base,
          x: W - M - 7,
          y: 6.75,
          w: 7,
          h: 0.3,
          fontSize: 10,
          color: BRAND.stoneDark,
          align: "right",
        },
      );
      return;
    }
    case "section": {
      slide.background = { color: BRAND.panel };
      slide.addText(s.number, {
        ...base,
        x: M,
        y: 1.6,
        w: 4,
        h: 1.6,
        fontSize: 96,
        bold: true,
        color: BRAND.stoneDark,
      });
      slide.addText(s.title, {
        ...base,
        x: M,
        y: 3.35,
        w: W - 2 * M,
        h: 1,
        fontSize: 44,
        bold: true,
      });
      if (s.blurb)
        slide.addText(s.blurb, {
          ...base,
          x: M,
          y: 4.4,
          w: 9,
          h: 0.6,
          fontSize: 18,
          color: BRAND.stone,
        });
      monogram(pptx, slide, M, 7.0, 0.22, { tile: true });
      slide.addText(`Maverick Social · ${deck.projectName}`, {
        ...base,
        x: M + 0.34,
        y: 7.0,
        w: 8,
        h: 0.22,
        fontSize: 9,
        color: BRAND.stoneDark,
        valign: "middle",
      });
      slide.addText(String(index + 1), {
        ...base,
        x: W - M - 1,
        y: 7.0,
        w: 1,
        h: 0.22,
        fontSize: 9,
        color: BRAND.stoneDark,
        align: "right",
        valign: "middle",
      });
      return;
    }
    case "closing": {
      chrome(pptx, slide, deck, s, index);
      slide.addText(runs(s.body, 18, { gap: 10 }), {
        ...base,
        x: M,
        y: CONTENT_TOP,
        w: 8.2,
        h: CONTENT_BOTTOM - CONTENT_TOP,
        valign: "top",
      });
      monogram(pptx, slide, W - M - 2.6, 2.2, 2.6, { tile: true });
      return;
    }
  }

  chrome(pptx, slide, deck, s, index);
  const width = W - 2 * M;
  const height = CONTENT_BOTTOM - CONTENT_TOP;

  switch (s.layout) {
    case "text":
      slide.addText(runs(s.body, 18, { gap: 10 }), {
        ...base,
        x: M,
        y: CONTENT_TOP,
        w: 10.5,
        h: height,
        valign: "top",
        fit: "shrink",
      });
      break;
    case "columns": {
      const gap = 0.3;
      const n = s.cards.length;
      const cw = (width - gap * (n - 1)) / n;
      const ch = s.footnote ? height - 0.6 : height;
      const size = n >= 4 ? 12.5 : n === 3 ? 14 : 15.5;
      s.cards.forEach((card, i) => {
        const x = M + i * (cw + gap);
        panel(pptx, slide, x, CONTENT_TOP, cw, ch);
        slide.addText(card.title, {
          ...base,
          x: x + 0.25,
          y: CONTENT_TOP + 0.22,
          w: cw - 0.5,
          h: 0.6,
          fontSize: 17,
          bold: true,
          valign: "top",
          fit: "shrink",
        });
        slide.addText(runs(card.body, size, { color: BRAND.cream, gap: 6 }), {
          ...base,
          x: x + 0.25,
          y: CONTENT_TOP + 0.9,
          w: cw - 0.5,
          h: ch - 1.1,
          valign: "top",
          fit: "shrink",
        });
      });
      if (s.footnote)
        slide.addText(s.footnote, {
          ...base,
          x: M,
          y: CONTENT_BOTTOM - 0.4,
          w: width,
          h: 0.4,
          fontSize: 13,
          color: BRAND.stone,
          italic: true,
        });
      break;
    }
    case "facts": {
      const cols = s.facts.length > 6 ? 4 : 3;
      const rows = Math.ceil(s.facts.length / cols);
      const gap = 0.22;
      const fw = (width - gap * (cols - 1)) / cols;
      const fh = Math.min(
        1.35,
        (height - (s.body?.length ? 0.8 : 0) - gap * (rows - 1)) / rows,
      );
      s.facts.forEach((fact, i) => {
        const x = M + (i % cols) * (fw + gap);
        const y = CONTENT_TOP + Math.floor(i / cols) * (fh + gap);
        panel(pptx, slide, x, y, fw, fh);
        slide.addText(fact.label.toUpperCase(), {
          ...base,
          x: x + 0.22,
          y: y + 0.16,
          w: fw - 0.44,
          h: 0.25,
          fontSize: 9.5,
          color: BRAND.stone,
          charSpacing: 1.5,
        });
        slide.addText(fact.value, {
          ...base,
          x: x + 0.22,
          y: y + 0.44,
          w: fw - 0.44,
          h: fh - (fact.note ? 0.85 : 0.6),
          fontSize: 17,
          bold: true,
          valign: "top",
          fit: "shrink",
        });
        if (fact.note)
          slide.addText(fact.note, {
            ...base,
            x: x + 0.22,
            y: y + fh - 0.38,
            w: fw - 0.44,
            h: 0.25,
            fontSize: 10,
            color: BRAND.stone,
          });
      });
      if (s.body?.length) {
        const y = CONTENT_TOP + rows * (fh + gap) + 0.1;
        slide.addText(runs(s.body, 15, { color: BRAND.stone }), {
          ...base,
          x: M,
          y,
          w: width,
          h: Math.max(0.4, CONTENT_BOTTOM - y),
          valign: "top",
          fit: "shrink",
        });
      }
      break;
    }
    case "table": {
      if (!s.rows.length) {
        slide.addText(s.empty ?? "Nothing here yet.", {
          ...base,
          x: M,
          y: CONTENT_TOP,
          w: width,
          h: 0.5,
          fontSize: 16,
          color: BRAND.stone,
        });
        break;
      }
      const total = s.columns.reduce((sum, column) => sum + column.width, 0);
      const border = { type: "solid" as const, pt: 0.75, color: BRAND.raised };
      const none = { type: "none" as const };
      const cell = (text: string, header: boolean): PptxGenJS.TableCell => ({
        text,
        options: {
          fontFace: BRAND.font,
          fontSize: header ? 10.5 : 13,
          bold: header,
          color: header ? BRAND.stone : BRAND.cream,
          fill: { color: header ? BRAND.panel : BRAND.black },
          border: [none, none, border, none],
          margin: [0.06, 0.1, 0.06, 0.1],
          valign: "middle",
        },
      });
      slide.addTable(
        [
          s.columns.map((column) => cell(column.label.toUpperCase(), true)),
          ...s.rows.map((row) => row.map((value) => cell(value, false))),
        ],
        {
          x: M,
          y: CONTENT_TOP,
          w: width,
          colW: s.columns.map((column) => (column.width / total) * width),
          rowH: 0.42,
          autoPage: false,
        },
      );
      break;
    }
    case "timeline": {
      const step = Math.min(0.52, height / Math.max(s.items.length, 1));
      slide.addShape(pptx.ShapeType.line, {
        x: M + 1.55,
        y: CONTENT_TOP + 0.12,
        w: 0,
        h: step * (s.items.length - 1 || 0.01),
        line: { color: BRAND.raised, width: 1.5 },
      });
      s.items.forEach((item, i) => {
        const y = CONTENT_TOP + i * step;
        slide.addText(item.when, {
          ...base,
          x: M,
          y,
          w: 1.35,
          h: 0.3,
          fontSize: 16,
          bold: true,
          color: BRAND.gold,
          align: "right",
          valign: "middle",
        });
        slide.addShape(pptx.ShapeType.ellipse, {
          x: M + 1.49,
          y: y + 0.09,
          w: 0.12,
          h: 0.12,
          fill: { color: item.tag ? BRAND.gold : BRAND.stone },
          line: { type: "none" },
        });
        slide.addText(item.what, {
          ...base,
          x: M + 1.85,
          y,
          w: width - 1.85,
          h: 0.3,
          fontSize: 16,
          valign: "middle",
          fit: "shrink",
        });
      });
      break;
    }
  }
}

/** The .pptx bytes for a deck. */
export async function deckToPptx(
  deck: SlideDeck,
  now: Date = new Date(),
): Promise<Uint8Array> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Maverick Social";
  pptx.company = "Maverick Social";
  pptx.title = deck.fileName;
  pptx.theme = { headFontFace: BRAND.font, bodyFontFace: BRAND.font };
  const madeOn = formatDate(now);
  deck.slides.forEach((slide, index) => draw(pptx, deck, slide, index, madeOn));
  const out = (await pptx.write({ outputType: "uint8array" })) as Uint8Array;
  return out;
}

export const PPTX_TYPE =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
