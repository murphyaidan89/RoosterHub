import { describe, expect, it } from "vitest";

import { daysLeftLabel, rightsEndingSoon } from "@/lib/rights";

describe("usage rights ending soon", () => {
  const input = {
    licences: [
      { id: "l1", projectId: "p1", asset: "Track A", source: "Artlist", kind: "music", territories: "Worldwide", expires: "2027-01-10" },
      { id: "l2", projectId: null, asset: "Stock B", source: "Pond5", kind: "stock", territories: "EU", expires: "2027-06-01" },
      { id: "l3", projectId: null, asset: "Forever", source: "Own", kind: "music", territories: "All", expires: null },
    ],
    buyouts: [{ id: "b1", clientId: "c1", asset: "Hero film", media: "Online", territory: "IE", expires: "2026-12-20", status: "expiring" }],
  };

  it("lists what ends in the next 60 days, soonest first", () => {
    const items = rightsEndingSoon(input, "2026-12-18");
    expect(items.map((item) => item.id)).toEqual(["b1", "l1"]);
    expect(items[0].daysLeft).toBe(2);
    expect(daysLeftLabel(items[1].daysLeft)).toBe("ends in 23 days");
  });
});
