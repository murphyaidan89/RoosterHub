import type { CSSProperties, ReactNode } from "react";

import { BRAND, type Paragraph, type Slide, type SlideDeck } from "@/lib/slides/model";

/**
 * The in-hub preview of a deck, drawn from the same model as the PowerPoint
 * that becomes the Google Slides file. Sizes are in container-query units, so
 * a slide looks the same as a thumbnail or full width (13.33 × 7.5 in = 100cqw).
 */

const inch = (n: number) => `${(n * 7.5).toFixed(3)}cqw`;
const pt = (n: number) => `${((n / 72) * 7.5).toFixed(3)}cqw`;
const hex = (value: string) => `#${value}`;

function Text({ paragraphs, size, color = BRAND.cream, gap = 0.55 }: { paragraphs: Paragraph[]; size: number; color?: string; gap?: number }) {
  return (
    <div style={{ fontSize: pt(size), color: hex(color), lineHeight: 1.3 }}>
      {paragraphs.map((paragraph, i) => (
        <p key={i} style={{ margin: `0 0 ${pt(size * gap)}`, display: "flex", gap: pt(size * 0.5) }}>
          {paragraph.bullet && <span aria-hidden>•</span>}
          <span>
            {paragraph.runs.map((run, j) =>
              run.link ? (
                <a key={j} href={run.link} target="_blank" rel="noreferrer" style={{ color: hex(BRAND.gold), textDecoration: "underline", fontWeight: run.bold ? 700 : undefined }}>
                  {run.text}
                </a>
              ) : (
                <span key={j} style={{ fontWeight: run.bold ? 700 : undefined }}>
                  {run.text}
                </span>
              ),
            )}
          </span>
        </p>
      ))}
    </div>
  );
}

function Mark({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 64 64" style={{ width: inch(size), height: inch(size), flex: "none" }} aria-hidden>
      <rect width="64" height="64" rx="12" fill={hex(BRAND.cream)} />
      <path d={`M${BRAND.monogram.map(([x, y]) => `${x} ${y}`).join("L")}Z`} fill={hex(BRAND.black)} />
    </svg>
  );
}

const panel: CSSProperties = { background: hex(BRAND.panel), border: `1px solid ${hex(BRAND.raised)}`, borderRadius: inch(0.08), padding: inch(0.22) };
const label: CSSProperties = { fontSize: pt(9.5), letterSpacing: "0.12em", textTransform: "uppercase", color: hex(BRAND.stone) };

function Frame({ slide, deck, index, children, background = BRAND.black }: { slide: Slide; deck: SlideDeck; index: number; children: ReactNode; background?: string }) {
  return (
    <div style={{ position: "absolute", inset: 0, background: hex(background), padding: `${inch(0.5)} ${inch(0.7)} 0`, display: "flex", flexDirection: "column" }}>
      {slide.layout !== "section" && slide.layout !== "cover" && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: inch(0.32) }}>
            <span style={{ ...label, fontSize: pt(11) }}>{slide.kicker}</span>
            {slide.ai && (
              <span style={{ fontSize: pt(10), color: hex(BRAND.violet), border: `1px solid ${hex(BRAND.violet)}`, background: "#2c2338", borderRadius: 999, padding: `${inch(0.03)} ${inch(0.16)}` }}>AI draft</span>
            )}
          </div>
          <h3 style={{ fontSize: pt(30), fontWeight: 700, margin: `${inch(0.02)} 0 ${inch(0.45)}`, lineHeight: 1.15, color: hex(BRAND.cream) }}>{slide.title}</h3>
        </>
      )}
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>{children}</div>
      <div style={{ display: "flex", alignItems: "center", gap: inch(0.12), height: inch(0.62), fontSize: pt(9), color: hex(BRAND.stoneDark) }}>
        <Mark size={0.22} />
        <span style={{ flex: 1 }}>Maverick Social · {deck.projectName}</span>
        <span>{index + 1}</span>
      </div>
    </div>
  );
}

function Body({ slide }: { slide: Slide }) {
  switch (slide.layout) {
    case "text":
      return <Text paragraphs={slide.body} size={18} gap={0.55} />;
    case "closing":
      return (
        <div style={{ display: "flex", justifyContent: "space-between", gap: inch(0.6) }}>
          <div style={{ width: inch(8.2) }}>
            <Text paragraphs={slide.body} size={18} />
          </div>
          <Mark size={2.6} />
        </div>
      );
    case "columns": {
      const n = slide.cards.length;
      const size = n >= 4 ? 12.5 : n === 3 ? 14 : 15.5;
      return (
        <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: inch(0.2) }}>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${n}, 1fr)`, gap: inch(0.3), flex: 1, minHeight: 0 }}>
            {slide.cards.map((card, i) => (
              <div key={i} style={{ ...panel, padding: inch(0.25), overflow: "hidden" }}>
                <div style={{ fontSize: pt(17), fontWeight: 700, marginBottom: inch(0.25), color: hex(BRAND.cream) }}>{card.title}</div>
                <Text paragraphs={card.body} size={size} gap={0.4} />
              </div>
            ))}
          </div>
          {slide.footnote && <div style={{ fontSize: pt(13), fontStyle: "italic", color: hex(BRAND.stone), paddingBottom: inch(0.1) }}>{slide.footnote}</div>}
        </div>
      );
    }
    case "facts": {
      const cols = slide.facts.length > 6 ? 4 : 3;
      return (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: inch(0.22) }}>
            {slide.facts.map((fact, i) => (
              <div key={i} style={{ ...panel, minHeight: inch(1.2) }}>
                <div style={label}>{fact.label}</div>
                <div style={{ fontSize: pt(17), fontWeight: 700, marginTop: inch(0.06), color: hex(BRAND.cream), lineHeight: 1.2 }}>{fact.value}</div>
                {fact.note && <div style={{ fontSize: pt(10), color: hex(BRAND.stone), marginTop: inch(0.06) }}>{fact.note}</div>}
              </div>
            ))}
          </div>
          {slide.body && (
            <div style={{ marginTop: inch(0.3) }}>
              <Text paragraphs={slide.body} size={15} color={BRAND.stone} />
            </div>
          )}
        </div>
      );
    }
    case "table": {
      if (!slide.rows.length) return <div style={{ fontSize: pt(16), color: hex(BRAND.stone) }}>{slide.empty ?? "Nothing here yet."}</div>;
      const total = slide.columns.reduce((sum, column) => sum + column.width, 0);
      return (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: pt(13), color: hex(BRAND.cream) }}>
          <colgroup>
            {slide.columns.map((column, i) => (
              <col key={i} style={{ width: `${(column.width / total) * 100}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr style={{ background: hex(BRAND.panel) }}>
              {slide.columns.map((column, i) => (
                <th key={i} style={{ ...label, fontSize: pt(10.5), textAlign: "left", fontWeight: 700, padding: `${inch(0.08)} ${inch(0.1)}`, borderBottom: `1px solid ${hex(BRAND.raised)}` }}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slide.rows.map((row, i) => (
              <tr key={i}>
                {row.map((value, j) => (
                  <td key={j} style={{ padding: `${inch(0.08)} ${inch(0.1)}`, borderBottom: `1px solid ${hex(BRAND.raised)}` }}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case "timeline":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: inch(0.14) }}>
          {slide.items.map((item, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: inch(0.2), fontSize: pt(16) }}>
              <span style={{ width: inch(1.35), textAlign: "right", fontWeight: 700, color: hex(BRAND.gold) }}>{item.when}</span>
              <span style={{ width: inch(0.12), height: inch(0.12), borderRadius: 999, background: hex(item.tag ? BRAND.gold : BRAND.stone), flex: "none" }} />
              <span style={{ color: hex(BRAND.cream) }}>{item.what}</span>
            </div>
          ))}
        </div>
      );
    default:
      return null;
  }
}

export function SlideView({ slide, deck, index }: { slide: Slide; deck: SlideDeck; index: number }) {
  return (
    <div
      style={{ containerType: "inline-size", aspectRatio: "16 / 9", position: "relative", overflow: "hidden", borderRadius: 6, fontFamily: "var(--font-figtree), Figtree, sans-serif", color: hex(BRAND.cream) }}
      className="ring-1 ring-border"
    >
      {slide.layout === "cover" ? (
        <div style={{ position: "absolute", inset: 0, background: hex(BRAND.black), padding: `${inch(0.65)} ${inch(0.7)}`, display: "flex", flexDirection: "column" }}>
          <Mark size={0.9} />
          <div style={{ marginTop: inch(1.2), ...label, fontSize: pt(14), fontWeight: 700, letterSpacing: "0.2em", color: hex(BRAND.gold) }}>{slide.deckLabel}</div>
          <div style={{ fontSize: pt(50), fontWeight: 700, lineHeight: 1.1, marginTop: inch(0.15) }}>{slide.title}</div>
          <div style={{ fontSize: pt(18), color: hex(BRAND.stone), marginTop: inch(0.25), lineHeight: 1.4 }}>
            {slide.subtitle.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          <div style={{ marginTop: "auto", borderTop: `1px solid ${hex(BRAND.raised)}`, paddingTop: inch(0.15), display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: pt(12), fontWeight: 700 }}>Maverick Social</span>
            <span style={{ fontSize: pt(10), color: hex(BRAND.stoneDark) }}>Made in Rooster</span>
          </div>
        </div>
      ) : slide.layout === "section" ? (
        <Frame slide={slide} deck={deck} index={index} background={BRAND.panel}>
          <div style={{ paddingTop: inch(1.1) }}>
            <div style={{ fontSize: pt(96), fontWeight: 700, color: hex(BRAND.stoneDark), lineHeight: 1 }}>{slide.number}</div>
            <div style={{ fontSize: pt(44), fontWeight: 700, marginTop: inch(0.3) }}>{slide.title}</div>
            {slide.blurb && <div style={{ fontSize: pt(18), color: hex(BRAND.stone), marginTop: inch(0.15) }}>{slide.blurb}</div>}
          </div>
        </Frame>
      ) : (
        <Frame slide={slide} deck={deck} index={index}>
          <Body slide={slide} />
        </Frame>
      )}
    </div>
  );
}

/** Every slide of a deck, one after another (or as a grid of thumbnails). */
export function SlideStrip({ deck, limit, columns = 1 }: { deck: SlideDeck; limit?: number; columns?: number }) {
  const slides = limit ? deck.slides.slice(0, limit) : deck.slides;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: columns > 1 ? 12 : 20 }}>
      {slides.map((slide, i) => (
        <SlideView key={i} slide={slide} deck={deck} index={i} />
      ))}
    </div>
  );
}
