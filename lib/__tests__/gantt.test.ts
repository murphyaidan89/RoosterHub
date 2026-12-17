import { describe, expect, it } from "vitest";

import { dayOffset, dragSpan, packLanes, spanOf, ticks, visibleRange } from "../gantt";

describe("timeline date maths", () => {
  it("reads a span from start and end, either of which may be missing", () => {
    expect(spanOf("2026-12-01", "2026-12-05")).toEqual({ start: "2026-12-01", end: "2026-12-05" });
    expect(spanOf(null, "2026-12-05")).toEqual({ start: "2026-12-05", end: "2026-12-05" });
    expect(spanOf("2026-12-09", "2026-12-05")).toEqual({ start: "2026-12-05", end: "2026-12-09" });
    expect(spanOf("", null)).toBeNull();
  });

  it("moves a bar whole, and stretches either end without crossing the other", () => {
    const span = { start: "2026-12-14", end: "2026-12-18" };
    expect(dragSpan(span, "move", 3)).toEqual({ start: "2026-12-17", end: "2026-12-21" });
    expect(dragSpan(span, "start", -2)).toEqual({ start: "2026-12-12", end: "2026-12-18" });
    expect(dragSpan(span, "end", 20)).toEqual({ start: "2026-12-14", end: "2027-01-07" });
    expect(dragSpan(span, "end", -10)).toEqual({ start: "2026-12-14", end: "2026-12-14" });
    expect(dragSpan(span, "start", 10)).toEqual({ start: "2026-12-18", end: "2026-12-18" });
  });

  it("starts on a Monday and covers today and every bar", () => {
    const range = visibleRange([{ start: "2027-02-01", end: "2027-03-10" }], "2026-12-17", "week");
    expect(new Date(range.from).getUTCDay()).toBe(1);
    expect(range.from <= "2026-12-10").toBe(true);
    expect(dayOffset(range.from, "2027-03-10")).toBeLessThan(range.days);
  });

  it("packs bars that don't overlap into one lane", () => {
    expect(
      packLanes([
        { start: "2026-12-01", end: "2026-12-03" },
        { start: "2026-12-02", end: "2026-12-04" },
        { start: "2026-12-05", end: "2026-12-06" },
      ]),
    ).toEqual([0, 1, 0]);
  });

  it("labels months and weeks for the header", () => {
    const head = ticks("2026-12-28", 14, "week");
    expect(head.months.map((m) => m.label)).toEqual(["Dec 2026", "Jan 2027"]);
    expect(head.minor.map((m) => m.label)).toEqual(["28/12", "04/01"]);
  });
});

describe("joining back-to-back bars", () => {
  it("joins the same booking on consecutive days, and keeps gaps apart", async () => {
    const { mergeAdjacent } = await import("../gantt");
    const rows = [
      { id: "1", key: "a", start: "2026-12-18", end: "2026-12-18" },
      { id: "2", key: "a", start: "2026-12-19", end: "2026-12-19" },
      { id: "3", key: "a", start: "2026-12-22", end: "2026-12-22" },
      { id: "4", key: "b", start: "2026-12-19", end: "2026-12-19" },
    ];
    expect(mergeAdjacent(rows, (row) => row.key).map((row) => [row.id, row.start, row.end])).toEqual([
      ["1", "2026-12-18", "2026-12-19"],
      ["3", "2026-12-22", "2026-12-22"],
      ["4", "2026-12-19", "2026-12-19"],
    ]);
  });
});
