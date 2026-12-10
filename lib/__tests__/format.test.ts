import { describe, expect, it } from "vitest";

import { dayLabel, formatDate, formatDateTime, formatLongDate, formatTime, greeting, startOfDublinDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

describe("dates", () => {
  it("uses DD/MM/YYYY in Europe/Dublin", () => {
    // 23:30 UTC on 31 May is 00:30 on 1 June in Dublin (summer time).
    expect(formatDate("2026-05-31T23:30:00Z")).toBe("01/06/2026");
    expect(formatDateTime("2026-12-07T10:29:00Z")).toBe("07/12/2026 10:29");
    expect(formatLongDate("2026-12-07T10:29:00Z")).toBe("Monday 07/12/2026");
  });

  it("greets by Irish time", () => {
    expect(greeting("2026-12-07T08:00:00Z")).toBe("Good morning");
    expect(greeting("2026-07-07T11:30:00Z")).toBe("Good afternoon"); // 12:30 IST
    expect(greeting("2026-12-07T19:00:00Z")).toBe("Good evening");
  });
});

describe("money", () => {
  it("formats integer cents in euro, sterling and dollars", () => {
    expect(formatMoney(125000)).toBe("€1,250.00");
    expect(formatMoney(98000, "GBP")).toBe("£980.00");
    expect(formatMoney(5, "USD")).toBe("US$0.05");
  });

  it("refuses fractional cents", () => {
    expect(() => formatMoney(10.5)).toThrow();
  });
});

describe("day labels", () => {
  it("labels today, tomorrow and later in Irish time", () => {
    const now = "2026-12-07T10:00:00Z";
    expect(dayLabel("2026-12-07T23:30:00Z", now)).toBe("Today");
    expect(dayLabel("2026-12-08T09:00:00Z", now)).toBe("Tomorrow");
    expect(dayLabel("2026-12-09T09:00:00Z", now)).toBe("Wed 09/12");
    expect(formatTime("2026-07-07T13:30:00Z")).toBe("14:30");
    expect(startOfDublinDay("2026-07-07T13:30:00Z").toISOString()).toBe("2026-07-06T23:00:00.000Z");
  });
});
