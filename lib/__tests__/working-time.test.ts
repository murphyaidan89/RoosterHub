import { describe, expect, it } from "vitest";

import { checkShootDay, type DayInput } from "@/lib/working-time/check";
import { detectJurisdiction } from "@/lib/working-time/country";
import { JURISDICTIONS } from "@/lib/working-time/rules";

const day = (over: Partial<DayInput> = {}): DayInput => ({ id: "d1", projectId: "p1", date: "2027-03-10", callTime: "08:00", wrapTime: "19:00", lunch: "12:30", runningOrder: [], location: "Kilbrannagh", ...over });
const ids = (input: Parameters<typeof checkShootDay>[0]) => checkShootDay(input).findings.map((row) => row.id);
const base = { code: "IE" as const, allDays: [] as DayInput[], bookings: [] };

describe("working time: country from the location", () => {
  it("reads the address first", () => {
    expect(detectJurisdiction({ address: "Kilbrannagh, Co. Wicklow, Ireland" }).code).toBe("IE");
    expect(detectJurisdiction({ address: "Royal Portrush, Dunluce Road, Portrush BT56 8JQ" }).code).toBe("NI");
    expect(detectJurisdiction({ address: "Newcastle, Co. Down" }).code).toBe("NI");
    expect(detectJurisdiction({ address: "The Belfry, Sutton Coldfield B76 9PR, United Kingdom" }).code).toBe("GB");
    expect(detectJurisdiction({ address: "St Andrews, Fife, Scotland" }).code).toBe("GB");
    expect(detectJurisdiction({ address: "Adare Manor, Adare V94 W8WR" }).code).toBe("IE");
    expect(detectJurisdiction({ address: "Valderrama, Sotogrande, Spain" }).code).toBe("EU");
  });

  it("falls back to coordinates, then to Ireland", () => {
    expect(detectJurisdiction({ address: "Golf club", lat: 54.6, lng: -5.93 })).toEqual({ code: "NI", how: "coordinates" }); // Belfast
    expect(detectJurisdiction({ address: "Golf club", lat: 54.95, lng: -7.73 }).code).toBe("IE"); // Letterkenny, Donegal
    expect(detectJurisdiction({ address: "Golf club", lat: 54.0, lng: -6.4 }).code).toBe("IE"); // Dundalk
    expect(detectJurisdiction({ address: "Golf club", lat: 51.5, lng: -0.12 }).code).toBe("GB"); // London
    expect(detectJurisdiction(null)).toEqual({ code: "IE", how: "default" });
  });

  it("every country has sources and a checked date", () => {
    for (const rules of Object.values(JURISDICTIONS)) {
      expect(rules.sources.length).toBeGreaterThan(0);
      expect(rules.checkedOn).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    }
  });
});

describe("working time: one day", () => {
  it("passes a standard 10+1 day with lunch on time", () => {
    expect(ids({ ...base, day: day() })).toEqual([]);
  });

  it("flags a late lunch under Irish law and the crew agreement, with a fix", () => {
    const result = checkShootDay({ ...base, day: day({ callTime: "06:15", lunch: "12:30", wrapTime: "17:00" }) });
    const lawBreak = result.findings.find((row) => row.id === "break-4.5")!;
    expect(lawBreak.severity).toBe("law");
    expect(lawBreak.fix).toContain("10:45");
    expect(result.findings.find((row) => row.id === "lunch-late")!.fix).toContain("11:45");
  });

  it("Irish law wants a break within 4½ hours even when lunch is inside the crew agreement's window", () => {
    expect(ids({ ...base, day: day({ lunch: "13:00" }) })).toEqual(["break-4.5"]);
  });

  it("a mid-morning break in the running order satisfies the 4½-hour rule", () => {
    const found = ids({ ...base, day: day({ callTime: "07:00", lunch: "12:15", wrapTime: "18:00", runningOrder: [{ time: "10:30", item: "Tea break" }] }) });
    expect(found).not.toContain("break-4.5");
  });

  it("UK only needs a 20-minute break over 6 hours", () => {
    const found = ids({ ...base, code: "GB", day: day({ callTime: "06:15", lunch: "11:30", wrapTime: "17:15" }) });
    expect(found).not.toContain("break-6");
    expect(found).not.toContain("lunch-late");
    expect(ids({ ...base, code: "GB", day: day({ lunch: null, wrapTime: "16:00" }) })).toContain("break-6");
  });

  it("flags long days: overtime, over the agreement, and over the legal rest", () => {
    expect(ids({ ...base, code: "GB", day: day({ wrapTime: "19:30" }) })).toContain("overtime");
    expect(ids({ ...base, code: "GB", day: day({ wrapTime: "20:30" }) })).toContain("day-long");
    const tooLong = checkShootDay({ ...base, day: day({ callTime: "06:00", wrapTime: "20:00" }) });
    expect(tooLong.findings[0]).toMatchObject({ id: "day-too-long", severity: "law" });
    expect(tooLong.findings[0].fix).toContain("19:00");
  });

  it("handles a wrap after midnight", () => {
    const result = checkShootDay({ ...base, day: day({ callTime: "14:00", lunch: "18:30", wrapTime: "01:00" }) });
    expect(result.hours?.span).toBe(11);
    expect(result.findings.map((row) => row.id)).toContain("past-midnight");
  });

  it("asks for a wrap time rather than guessing", () => {
    expect(ids({ ...base, day: day({ wrapTime: null }) })).toContain("no-wrap");
  });
});

describe("working time: turnaround and weekly rest", () => {
  const d1 = day({ id: "d1", date: "2027-03-10", callTime: "07:00", lunch: "12:00", wrapTime: "21:00" });
  const d2 = day({ id: "d2", date: "2027-03-11", callTime: "06:00", lunch: "11:00", wrapTime: "16:00" });

  it("same project, nobody booked yet: checks the project's next day", () => {
    const result = checkShootDay({ ...base, day: d1, allDays: [d1, d2] });
    const turn = result.findings.find((row) => row.id === "turnaround-after")!;
    expect(turn.severity).toBe("law");
    expect(turn.title).toContain("9h");
    expect(turn.fix).toContain("19:00");
  });

  it("follows the same crew member across projects", () => {
    const other = { ...d2, id: "x2", projectId: "p2", location: "Bray seafront" };
    const bookings = [
      { crewId: "c1", shootDayId: "d1", status: "confirmed", backup: false },
      { crewId: "c1", shootDayId: "x2", status: "pencil", backup: false },
    ];
    const result = checkShootDay({ ...base, day: other, allDays: [d1, other], bookings, crewNames: { c1: "Aoife" } });
    const turn = result.findings.find((row) => row.id === "turnaround-before")!;
    expect(turn.detail).toContain("Aoife");
    expect(turn.detail).toContain("Kilbrannagh");
  });

  it("ignores backup-date pencils and released crew", () => {
    const other = { ...d2, id: "x2", projectId: "p2" };
    const bookings = [
      { crewId: "c1", shootDayId: "d1", status: "confirmed", backup: false },
      { crewId: "c1", shootDayId: "x2", status: "released", backup: false },
    ];
    expect(ids({ ...base, day: d1, allDays: [d1, other], bookings })).not.toContain("turnaround-after");
  });

  it("flags 7 days in a row", () => {
    const week = Array.from({ length: 7 }, (_, i) => day({ id: `w${i}`, date: `2027-03-1${i}` }));
    const result = checkShootDay({ ...base, day: week[3], allDays: week });
    expect(result.findings.find((row) => row.id === "weekly-rest")).toMatchObject({ severity: "law" });
  });
});
